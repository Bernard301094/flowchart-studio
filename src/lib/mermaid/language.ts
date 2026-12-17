import { StreamLanguage, type StreamParser } from '@codemirror/language';

interface MermaidStreamState {
  inQuote: boolean;
}

/** Resaltado de sintaxis ligero para flowchart Mermaid en CodeMirror. */
const mermaidFlowchartParser: StreamParser<MermaidStreamState> = {
  name: 'mermaid',
  startState: () => ({ inQuote: false }),
  token(stream, state) {
    if (state.inQuote) {
      while (!stream.eol()) {
        if (stream.next() === '"') {
          state.inQuote = false;
          break;
        }
      }
      return 'string';
    }
    if (stream.sol() && stream.match(/^\s*%%.*/)) return 'comment';
    if (stream.eatSpace()) return null;
    if (stream.match(/^(flowchart|graph)\b/)) return 'keyword';
    if (stream.match(/^(TD|TB|LR|RL|BT)\b/)) return 'atom';
    if (stream.match(/^(subgraph|end|direction|classDef|class|style|linkStyle|click)\b/)) return 'keyword';
    if (stream.match(/^<?(-{2,}|={2,}|-\.+-)[>ox]?/) || stream.match(/^-{3,}|^={3,}/)) return 'operator';
    if (stream.match(/^\|[^|]*\|/)) return 'string';
    if (stream.peek() === '"') {
      stream.next();
      state.inQuote = true;
      return 'string';
    }
    if (stream.match(/^(\(\[|\]\)|\[\/|\/\]|\[\\|\\\]|\(\(|\)\)|\[\[|\]\]|\{\{|\}\}|[[\](){}>])/)) return 'bracket';
    if (stream.match(/^[\p{L}\p{N}_]+/u)) return 'variableName';
    stream.next();
    return null;
  },
  languageData: { commentTokens: { line: '%%' } },
};

export const mermaidLanguage = StreamLanguage.define(mermaidFlowchartParser);
