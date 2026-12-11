/**
 * Manual mock for lucide-react-native in Jest.
 * lucide-react-native ships only ESM (.mjs) which Jest cannot parse.
 * This mock stubs every named export as a simple React Native View component.
 */
'use strict';

const React = require('react');
const { View } = require('react-native');

/**
 * Creates a stub icon component that renders a View with a testID
 * matching the icon name. This lets tests query icons by testID if needed.
 */
function createIcon(name) {
  const Icon = (props) =>
    React.createElement(View, {
      testID: `icon-${name}`,
      accessibilityLabel: props['accessibilityLabel'] || name,
      ...props,
    });
  Icon.displayName = name;
  return Icon;
}

// Export all icons used in our components (add more as needed)
module.exports = {
  Sparkles: createIcon('Sparkles'),
  X: createIcon('X'),
  Send: createIcon('Send'),
  Mic: createIcon('Mic'),
  Trash2: createIcon('Trash2'),
  ExternalLink: createIcon('ExternalLink'),
  Search: createIcon('Search'),
  Filter: createIcon('Filter'),
  Plus: createIcon('Plus'),
  ChevronRight: createIcon('ChevronRight'),
  ChevronDown: createIcon('ChevronDown'),
  ChevronUp: createIcon('ChevronUp'),
  Share: createIcon('Share'),
  Download: createIcon('Download'),
  BookOpen: createIcon('BookOpen'),
  Clock: createIcon('Clock'),
  CheckCircle: createIcon('CheckCircle'),
  AlertCircle: createIcon('AlertCircle'),
  XCircle: createIcon('XCircle'),
  Globe: createIcon('Globe'),
  Newspaper: createIcon('Newspaper'),
  Briefcase: createIcon('Briefcase'),
  User: createIcon('User'),
  Moon: createIcon('Moon'),
  Sun: createIcon('Sun'),
  Monitor: createIcon('Monitor'),
  LogOut: createIcon('LogOut'),
  ArrowLeft: createIcon('ArrowLeft'),
  MoreHorizontal: createIcon('MoreHorizontal'),
  RefreshCw: createIcon('RefreshCw'),
  Star: createIcon('Star'),
  Zap: createIcon('Zap'),
  Info: createIcon('Info'),
  Link: createIcon('Link'),
  Copy: createIcon('Copy'),
  Check: createIcon('Check'),
  StopCircle: createIcon('StopCircle'),
  Bot: createIcon('Bot'),
  Wrench: createIcon('Wrench'),
  Layers: createIcon('Layers'),
  MapPin: createIcon('MapPin'),
  TrendingUp: createIcon('TrendingUp'),
  Languages: createIcon('Languages'),
  Volume2: createIcon('Volume2'),
  VolumeX: createIcon('VolumeX'),
  Wand2: createIcon('Wand2'),
  Image: createIcon('Image'),
  History: createIcon('History'),
  PlusCircle: createIcon('PlusCircle'),
  FileText: createIcon('FileText'),
  ShieldCheck: createIcon('ShieldCheck'),
  Flame: createIcon('Flame'),
  Compass: createIcon('Compass'),
  Cpu: createIcon('Cpu'),
  Landmark: createIcon('Landmark'),
  FlaskConical: createIcon('FlaskConical'),
  HeartPulse: createIcon('HeartPulse'),
  Palette: createIcon('Palette'),
  CloudSun: createIcon('CloudSun'),
  Trophy: createIcon('Trophy'),
};

