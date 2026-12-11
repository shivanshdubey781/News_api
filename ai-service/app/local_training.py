"""Optional local LoRA training over saved chat turns.

Training produces candidate adapters only. The existing Groq/Gemini inference
route is deliberately not changed or automatically replaced.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

from app import db
from app.config import settings

logger = logging.getLogger(__name__)


def train_daily_chat_adapter() -> Dict[str, Any]:
    """Train one local adapter from chat turns added since the previous run."""
    if not settings.enable_daily_chat_training:
        return {"status": "disabled"}
    if not settings.local_training_base_model:
        logger.error("Daily chat training is enabled but LOCAL_TRAINING_BASE_MODEL is empty.")
        return {"status": "configuration_error"}

    run_date = datetime.now(timezone.utc).date().isoformat()
    try:
        if not db.claim_chat_training_run(run_date):
            logger.info("Local chat training already claimed for %s.", run_date)
            return {"status": "already_run"}
    except Exception as exc:
        logger.error("Could not claim local training run: %s", type(exc).__name__)
        return {"status": "database_error"}

    try:
        try:
            import torch
            from datasets import Dataset
            from peft import LoraConfig, PeftModel, TaskType, get_peft_model
            from transformers import (
                AutoModelForCausalLM,
                AutoTokenizer,
                DataCollatorForLanguageModeling,
                Trainer,
                TrainingArguments,
            )
        except ImportError as exc:
            raise RuntimeError(
                "Install ai-service/requirements-training.txt to enable local training."
            ) from exc

        previous = db.latest_successful_training_run()
        since = previous.get("completed_at") if previous else None
        chats = db.get_chats_for_training(since)
        examples = [
            (str(row.get("question", "")).strip(), str(row.get("answer", "")).strip())
            for row in chats
            if str(row.get("question", "")).strip() and str(row.get("answer", "")).strip()
        ]
        if len(examples) < settings.local_training_min_examples:
            db.finish_chat_training_run(
                run_date, "skipped", example_count=len(examples),
                reason="below_minimum_examples", base_model=settings.local_training_base_model,
            )
            logger.info("Skipping local training: %d/%d new chat examples.",
                        len(examples), settings.local_training_min_examples)
            return {"status": "skipped", "example_count": len(examples)}

        output_root = Path(settings.local_training_output_dir).resolve()
        output_dir = output_root / run_date
        output_dir.mkdir(parents=True, exist_ok=False)

        tokenizer = AutoTokenizer.from_pretrained(settings.local_training_base_model)
        if tokenizer.pad_token is None:
            tokenizer.pad_token = tokenizer.eos_token
        model = AutoModelForCausalLM.from_pretrained(settings.local_training_base_model)

        if (previous
                and previous.get("base_model") == settings.local_training_base_model
                and previous.get("adapter_dir")
                and Path(previous["adapter_dir"]).exists()):
            model = PeftModel.from_pretrained(model, previous["adapter_dir"], is_trainable=True)
        else:
            model = get_peft_model(
                model,
                LoraConfig(
                    task_type=TaskType.CAUSAL_LM,
                    r=8,
                    lora_alpha=16,
                    lora_dropout=0.05,
                    target_modules=["q_proj", "v_proj"],
                ),
            )

        texts: List[str] = []
        for question, answer in examples:
            messages = [{"role": "user", "content": question},
                        {"role": "assistant", "content": answer}]
            if getattr(tokenizer, "chat_template", None):
                text = tokenizer.apply_chat_template(
                    messages, tokenize=False, add_generation_prompt=False
                )
            else:
                text = f"User: {question}\nAssistant: {answer}{tokenizer.eos_token or ''}"
            texts.append(text)

        dataset = Dataset.from_dict({"text": texts})

        def tokenize_batch(batch):
            return tokenizer(
                batch["text"],
                truncation=True,
                max_length=settings.local_training_max_seq_length,
            )

        tokenized = dataset.map(tokenize_batch, batched=True, remove_columns=["text"])
        args = TrainingArguments(
            output_dir=str(output_dir / "checkpoints"),
            num_train_epochs=1,
            per_device_train_batch_size=1,
            gradient_accumulation_steps=4,
            learning_rate=2e-4,
            logging_steps=5,
            save_strategy="no",
            report_to="none",
            use_cpu=not torch.cuda.is_available(),
            dataloader_num_workers=0,
        )
        trainer = Trainer(
            model=model,
            args=args,
            train_dataset=tokenized,
            data_collator=DataCollatorForLanguageModeling(tokenizer=tokenizer, mlm=False),
        )
        result = trainer.train()
        model.save_pretrained(str(output_dir / "adapter"))
        tokenizer.save_pretrained(str(output_dir / "adapter"))

        metrics = {
            "train_loss": float(result.training_loss),
            "train_runtime_seconds": float(result.metrics.get("train_runtime", 0)),
            "example_count": len(examples),
            "adapter_dir": str(output_dir / "adapter"),
            "base_model": settings.local_training_base_model,
        }
        db.finish_chat_training_run(run_date, "completed", **metrics)
        logger.info("Local chat adapter trained: examples=%d loss=%.4f runtime=%.1fs",
                    len(examples), metrics["train_loss"], metrics["train_runtime_seconds"])
        return {"status": "completed", **metrics}
    except Exception as exc:
        try:
            db.finish_chat_training_run(
                run_date, "failed", error_type=type(exc).__name__,
                base_model=settings.local_training_base_model,
            )
        except Exception as db_exc:
            logger.error("Could not record failed training run: %s", type(db_exc).__name__)
        logger.error("Local chat training failed: %s", type(exc).__name__)
        return {"status": "failed", "error_type": type(exc).__name__}
