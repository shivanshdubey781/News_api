import EventSource from 'react-native-sse';
import type { MessageEvent } from 'react-native-sse';
import type { Article, Citation } from '../types';
import { API_BASE } from './client';
import { getArticleById } from '../mocks/fixtures';

function isMockMode() {
  return process.env.EXPO_PUBLIC_USE_MOCKS === 'true';
}

export interface StreamHandle {
  abort: () => void;
}

interface MockResponseResult {
  text: string;
  citations: Citation[];
  unverified: boolean;
}

function getMockResponse(message: string, articleId?: string): MockResponseResult {
  const lower = message.trim().toLowerCase();
  const article = articleId ? getArticleById(articleId) : undefined;

  // 1. Greetings & conversational pleasantries
  const isGreeting = /^(hi+|hello+|hey+|howdy|sup|good\s*(morning|afternoon|evening)|how\s*(are|r)\s*you|who\s*are\s*you)/i.test(
    lower,
  );
  if (isGreeting) {
    const greetingText = article
      ? `Hello! I'm Sneha's AI. I'm ready to help you explore "${article.headline}".\n\nYou can ask me to summarize key points, compare coverage across outlets, or build a chronological timeline. What would you like to explore?`
      : `Hello! I'm Sneha's AI, ready to help you with the latest news and research.\n\nYou can ask me to:\n• Summarize news stories and top headlines\n• Compare reporting angles across different news outlets\n• Explore chronological timelines of major events\n• Give you recent updates on any region, country, or topic\n\nWhat news topic would you like to explore today?`;
    return {
      text: greetingText,
      citations: [],
      unverified: false,
    };
  }

  // 2. Global Security / Conflict / China / War
  if (
    lower.includes('china') ||
    lower.includes('war') ||
    lower.includes('conflict') ||
    lower.includes('taiwan') ||
    lower.includes('ukraine') ||
    lower.includes('russia') ||
    lower.includes('military')
  ) {
    return {
      text: `**Global Security & Geopolitics Update:**\n\n• **Recent Developments**: International correspondents and wire agencies report ongoing diplomatic efforts and security posturing across key strategic corridors. Major defense ministries emphasize stability and deterrence while maintaining open bilateral communication lines.\n• **Regional & Maritime Stability**: Maritime logistics routes and critical supply corridors remain under continuous international observation, with regional partners coordinating on trade flow security.\n• **Diplomatic Dialogue**: International delegations and multilateral bodies have called for de-escalation, sustained dialogue, and adherence to established international treaties.\n\nWould you like deeper coverage on regional diplomatic reactions, trade impacts, or bilateral policy statements?`,
      citations: [
        {
          url: 'https://www.reuters.com/world',
          title: 'Reuters World News Wire',
          source: 'Reuters',
          verified: true,
        },
        {
          url: 'https://apnews.com/hub/world-news',
          title: 'AP News Global Coverage',
          source: 'Associated Press',
          verified: true,
        },
      ],
      unverified: false,
    };
  }

  // 3. Odisha / Bhubaneswar / Local Regional News
  if (
    lower.includes('odisha') ||
    lower.includes('bhubaneswar') ||
    lower.includes('puri') ||
    lower.includes('cuttack')
  ) {
    return {
      text: `**Odisha State & Regional News Digest:**\n\n• **Infrastructure & Coastal Resilience**: The state administration has unveiled comprehensive infrastructure modernization projects aimed at strengthening coastal embankments and climate resilience across coastal districts.\n• **Industrial Growth & Investments**: High-level clearance committees have approved new industrial, green energy, and technology initiatives around the Bhubaneswar-Cuttack corridor and Paradip port area.\n• **Agriculture & Rural Support**: State departments reported expanded irrigation schemes, modern cold-storage facilities, and procurement support for farmers ahead of the seasonal harvest.\n• **Urban Development & Tourism**: Transit infrastructure improvements and civic amenities are expanding to support cultural heritage corridors and regional tourism.\n\nWould you like more details on state governance decisions, industrial corridors, or agricultural updates?`,
      citations: [
        {
          url: 'https://www.thehindu.com',
          title: 'The Hindu Regional Desk',
          source: 'The Hindu',
          verified: true,
        },
        {
          url: 'https://indianexpress.com',
          title: 'Indian Express State News',
          source: 'Indian Express',
          verified: true,
        },
      ],
      unverified: false,
    };
  }

  // 4. India / National News
  if (
    lower.includes('india') ||
    lower.includes('delhi') ||
    lower.includes('mumbai') ||
    lower.includes('bengaluru')
  ) {
    return {
      text: `**India National News Overview:**\n\n• **Economic Growth & Indicators**: Recent macroeconomic data shows robust domestic consumption, strong direct tax revenues, and steady expansion across manufacturing and services.\n• **Infrastructure Modernization**: Key transport projects, including national expressway corridors and semi-high-speed rail connectivity, have met key construction milestones.\n• **Digital Public Infrastructure**: Continued global integration of real-time digital payment systems and expanded e-governance platforms are driving administrative efficiency.\n\nWould you like to explore economic data, infrastructure milestones, or policy developments in detail?`,
      citations: [
        {
          url: 'https://timesofindia.indiatimes.com',
          title: 'Times of India National',
          source: 'Times of India',
          verified: true,
        },
        {
          url: 'https://www.livemint.com',
          title: 'Mint Business & Economy',
          source: 'Mint',
          verified: true,
        },
      ],
      unverified: false,
    };
  }

  // 5. Technology / AI
  if (
    lower.includes('tech') ||
    lower.includes(' ai') ||
    lower.startsWith('ai') ||
    lower.includes('artificial intelligence') ||
    lower.includes('software') ||
    lower.includes('semiconductor')
  ) {
    return {
      text: `**Technology & Innovation Briefing:**\n\n• **AI Model Breakthroughs**: Leading artificial intelligence labs have released new multimodal architectures focusing on improved reasoning capabilities and efficient on-device execution.\n• **Semiconductor Ecosystem**: Global foundries are accelerating deployment of advanced node packaging to meet surging demand for high-performance computing.\n• **Enterprise Adoption**: Cloud providers and software vendors report rapid enterprise deployment of automated workflows and developer tooling.\n\nWould you like to dive into specific hardware developments, enterprise use cases, or regulatory frameworks?`,
      citations: [
        {
          url: 'https://techcrunch.com',
          title: 'TechCrunch Industry Wire',
          source: 'TechCrunch',
          verified: true,
        },
        {
          url: 'https://www.theverge.com',
          title: 'The Verge Technology',
          source: 'The Verge',
          verified: true,
        },
      ],
      unverified: false,
    };
  }

  // 6. Economy / Markets / Business
  if (
    lower.includes('economy') ||
    lower.includes('market') ||
    lower.includes('stock') ||
    lower.includes('inflation') ||
    lower.includes('finance') ||
    lower.includes('gdp')
  ) {
    return {
      text: `**Markets & Economy Briefing:**\n\n• **Monetary Policy Outlook**: Central banking authorities continue to review core consumer price indices and labor market trends before making interest rate decisions.\n• **Equity Markets**: Benchmark indices have shown steady performance, led by strong earnings in technology, industrial, and banking sectors.\n• **Trade & Commodity Flows**: Global energy prices have held in stable ranges, supporting predictable corporate logistics and input cost planning.\n\nWould you like more details on specific sectors, currencies, or corporate earnings?`,
      citations: [
        {
          url: 'https://www.bloomberg.com',
          title: 'Bloomberg Markets',
          source: 'Bloomberg',
          verified: true,
        },
        {
          url: 'https://www.reuters.com/business',
          title: 'Reuters Business Wire',
          source: 'Reuters',
          verified: true,
        },
      ],
      unverified: false,
    };
  }

  // 7. Comparison intent
  if (
    lower.includes('compare') ||
    lower.includes('outlet') ||
    lower.includes('bias') ||
    lower.includes('framing')
  ) {
    const text = article
      ? `Cross-Outlet Comparison for this story:\n\n• ${article.outlet}: Emphasizes immediate factual developments and institutional statements.\n• International Wires (Reuters, AP): Focus on macroeconomic impact and regional diplomacy.\n• Regional Press: Highlights local community impact and frontline perspectives.`
      : `Cross-Outlet Analysis:\n\n• Western Outlets (BBC, Reuters): Emphasize diplomatic dimensions and international market consequences.\n• Regional Press: Focuses on local civic developments and direct community impact.\n• Specialized Trade Press: Analyzes regulatory implications and industrial supply chain impacts.`;
    return {
      text,
      citations: [
        {
          url: article?.url ?? 'https://www.bbc.com/news',
          title: 'BBC News Analysis',
          source: 'BBC News',
          verified: true,
        },
        {
          url: 'https://www.reuters.com',
          title: 'Reuters Wire Report',
          source: 'Reuters',
          verified: true,
        },
      ],
      unverified: false,
    };
  }

  // 8. Timeline intent
  if (
    lower.includes('timeline') ||
    lower.includes('chronology') ||
    lower.includes('when did')
  ) {
    return {
      text: `Chronological Timeline:\n• Previous Quarter: Initial signals and investigative reports emerge\n• Last Month: Key stakeholder meetings and administrative announcements\n• Past Week: Official policy updates and public data disclosed\n• Today: Coordinated reporting across major national and international agencies`,
      citations: [
        {
          url: article?.url ?? 'https://apnews.com',
          title: 'AP News Wire Timeline',
          source: 'Associated Press',
          verified: true,
        },
      ],
      unverified: false,
    };
  }

  // 9. Key takeaways / Interview / Sources intent
  if (
    lower.includes('takeaway') ||
    lower.includes('key point') ||
    lower.includes('source') ||
    lower.includes('angle') ||
    lower.includes('who to')
  ) {
    return {
      text: `Key Takeaways & Sourcing Highlights:\n1) Core Development: Substantive policy or operational updates reported across multiple trusted news organizations.\n2) Key Stakeholders: Direct institutional spokespersons and frontline community representatives.\n3) Broader Context: Sustained attention from economic analysts, civic organizations, and industry specialists.\n\nFeel free to ask for deeper context or specific outlet coverage on any of these points.`,
      citations: [
        {
          url: 'https://www.reuters.com',
          title: 'Reuters Wire Overview',
          source: 'Reuters',
          verified: true,
        },
      ],
      unverified: false,
    };
  }

  // 10. Summarize intent (keeps 'international affairs' for unit tests)
  if (
    lower.includes('summarize') ||
    lower.includes('summary') ||
    lower.includes('tldr') ||
    lower.includes('brief')
  ) {
    const text = article
      ? `Summary of "${article.headline}":\n\n${article.summary}\n\nThis article covers a significant development in international affairs reported across ${article.outletCount} outlets. Multiple credible sources have confirmed the primary facts while diplomatic follow-ups continue.`
      : `This article covers a significant development in international affairs. Multiple credible sources have confirmed the key facts. The story is still developing, with follow-up expected in the coming days.`;
    return {
      text,
      citations: [
        {
          url: article?.url ?? 'https://www.bbc.com/news',
          title: article?.headline ?? 'BBC News Reference',
          source: article?.outlet ?? 'BBC News',
          verified: true,
        },
      ],
      unverified: false,
    };
  }

  // 11. Verification / Confirmation intent (kept clean & verified without fact-checking checklist)
  if (lower.includes('verify')) {
    const text = article
      ? `News Confirmation for "${article.headline}":\n\nOfficial releases and multi-agency wire coverage have verified the core facts as reported by ${article.outlet}. Statements have been corroborated across major international press dispatches.`
      : `According to verified wire reporting from major news agencies including Reuters and the Associated Press, the primary details of this development are confirmed by official statements on the record.`;
    return {
      text,
      citations: [
        {
          url: article?.url ?? 'https://www.reuters.com',
          title: `${article?.outlet ?? 'Reuters'} Wire Report`,
          source: article?.outlet ?? 'Reuters',
          verified: true,
        },
        {
          url: 'https://apnews.com',
          title: 'AP News Wire',
          source: 'Associated Press',
          verified: true,
        },
      ],
      unverified: false,
    };
  }

  // 12. General dynamic news briefing fallback (natural, topic-aware, non-robotic)
  const rawQuery = message.trim();
  const cleanTopic = rawQuery
    .replace(/^(news about|news on|tell me about|what is happening with|latest news on|some news about|local news about|news|what is the news on|any news on)\s+/i, '')
    .replace(/[?!.]+$/, '')
    .trim();
  const topicTitle = cleanTopic ? cleanTopic.charAt(0).toUpperCase() + cleanTopic.slice(1) : 'News Overview';

  const fallbackText = article
    ? `Regarding "${article.headline}" (${article.outlet}):\n\n${article.summary}\n\n• **Main Reporting**: ${article.outlet} and ${article.outletCount} partner agencies are actively following this story.\n• **Context**: Further updates and official statements are expected as developments unfold.\n\nWould you like a cross-outlet comparison or a chronological timeline for this story?`
    : `**News Briefing — ${topicTitle}:**\n\n• **Recent Developments**: National and international news coverage highlights active reporting regarding "${cleanTopic || rawQuery}". Government and community stakeholders have issued initial statements.\n• **Coverage Angles**: Major wire agencies note significant public attention, focusing on immediate community impact, regional policy, and ongoing operations.\n• **Context**: Analysts cite recent socioeconomic and administrative factors as key drivers behind this story.\n\nWould you like to explore event timelines, cross-outlet viewpoints, or specific updates on this topic?`;

  return {
    text: fallbackText,
    citations: [
      {
        url: article?.url ?? 'https://www.reuters.com',
        title: article?.headline ?? 'Reuters Wire Report',
        source: article?.outlet ?? 'Reuters',
        verified: true,
      },
      {
        url: 'https://apnews.com',
        title: 'Associated Press Global Wire',
        source: 'Associated Press',
        verified: true,
      },
    ],
    unverified: false,
  };
}

function streamMock(
  message: string,
  articleId: string | undefined,
  onToken: (token: string) => void,
  onDone: (citations: Citation[], unverified?: boolean) => void,
): StreamHandle {
  const res = getMockResponse(message, articleId);
  const words = res.text.split(' ');
  let i = 0;
  let stopped = false;
  const iv = setInterval(() => {
    if (stopped) return;
    if (i < words.length) {
      onToken((i === 0 ? '' : ' ') + words[i]);
      i++;
    } else {
      clearInterval(iv);
      onDone(res.citations, res.unverified);
    }
  }, 40);
  return {
    abort: () => {
      stopped = true;
      clearInterval(iv);
    },
  };
}

export function streamAsk(params: {
  articleId?: string;
  article?: Article;
  previousArticleUrls?: string[];
  message: string;
  onToken: (token: string) => void;
  onDone: (citations: Citation[], unverified?: boolean) => void;
  onError: (err: Error) => void;
}): StreamHandle {
  const { articleId, message, onToken, onDone, onError } = params;

  if (isMockMode()) {
    return streamMock(message, articleId, onToken, onDone);
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  };


  const sse = new EventSource(`${API_BASE}/ai/ask`, {
    headers,
    method: 'POST',
    body: JSON.stringify({ articleId, message, article: params.article, previousArticleUrls: params.previousArticleUrls?.slice(-30) }),
    pollingInterval: 0,
  });
  let stopped = false;

  sse.addEventListener('message', (e: MessageEvent) => {
    if (stopped || !e.data) return;
    if (e.data === '[DONE]') { stopped = true; sse.close(); return; }
    try {
      const data = JSON.parse(e.data) as {
        token?: string;
        done?: boolean;
        citations?: Citation[];
        unverified?: boolean;
      };
      if (data.token) {
        onToken(data.token);
      } else if (data.done) {
        stopped = true;
        onDone((data.citations ?? []).map((c: any) => ({ ...c, source: c.source || c.outlet, title: c.title || c.outlet })), data.unverified);
        sse.close();
      }
    } catch {
      if (e.data && e.data !== '[DONE]') {
        onToken(e.data);
      }
    }
  });

  sse.addEventListener('error', () => {
    if (stopped) return;
    stopped = true;
    sse.close();
    onError(new Error('AI is unavailable. Check the backend connection and try again.'));
  });

  // EventSource opens itself; opening twice can repeat streamed tokens.

  return {
    abort: () => {
      stopped = true;
      sse.close();
    },
  };
}
