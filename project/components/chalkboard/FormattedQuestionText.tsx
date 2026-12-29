import React, { useMemo } from 'react';
import { Platform, StyleSheet, Text, TextStyle, View } from 'react-native';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';

export interface FormattedQuestionTextProps {
  text: string;
  style?: TextStyle;
  compact?: boolean;
}

type ParsedQuestion =
  | {
      kind: 'pipe-match';
      lead: string;
      leftTitle: string;
      rightTitle: string;
      rows: Array<{ left: string; right: string }>;
      tail: string;
    }
  | {
      kind: 'assertion-reason';
      lead: string;
      assertionLabel: string;
      assertionText: string;
      reasonLabel: string;
      reasonText: string;
      tail: string;
    }
  | {
      kind: 'statements';
      tag: string;
      lead: string;
      items: Array<{ badge: string; body: string }>;
      tail: string;
    }
  | {
      kind: 'match';
      lead: string;
      leftTitle: string;
      rightTitle: string;
      leftRaw: string;
      rightRaw: string;
      tail: string;
    }
  | {
      kind: 'passage';
      context: string;
      question: string;
    }
  | {
      kind: 'multiline';
      lines: string[];
    }
  | {
      kind: 'standard';
      text: string;
    };

const CLOSING_QUESTION_RE =
  /(?:^|\s)((?:Which\s+(?:of\s+the\s+(?:above|following|statements)|one\s+of\s+the\s+following)|Select\s+the\s+correct|How\s+many\s+of\s+the\s+(?:above|statements|pairs)|Choose\s+the\s+correct|Identify\s+the\s+correct|In\s+the\s+light\s+of\s+the\s+above|Arrange\s+the\s+(?:above|following)|उपर्युक्त\s+(?:में\s+से|कथनों)|निम्नलिखित\s+में\s+से\s+कौन|सही\s+(?:उत्तर|कूट|विकल्प)\s+(?:का\s+चयन|चुनिए))[^]*)$/i;

function splitTailQuestion(raw: string): { main: string; tail: string } {
  const m = raw.match(CLOSING_QUESTION_RE);
  if (!m || m.index === undefined) return { main: raw.trim(), tail: '' };
  const splitIdx = m.index;
  const main = raw.slice(0, splitIdx).trim();
  const tail = m[1].trim();
  if (!main) return { main: raw.trim(), tail: '' };
  return { main, tail };
}

/**
 * Matches:
 * "Match List I with List II ...: List I | List II (A) SFS ... | (1) Selection ... (B) Non-SFS ... | (2) No ..."
 */
function parsePipeMatchTable(src: string): ParsedQuestion | null {
  const headerRe =
    /^(.*?)(List\s*[-–]?\s*(?:I|1|A)|Column\s*[-–]?\s*(?:I|1|A)|सूची\s*[-–]?\s*(?:I|1|क))\s*\|\s*(List\s*[-–]?\s*(?:II|2|B)|Column\s*[-–]?\s*(?:II|2|B)|सूची\s*[-–]?\s*(?:II|2|ख))\s*([\s\S]+)$/i;
  const m = src.match(headerRe);
  if (!m) return null;

  const lead = m[1].trim();
  const leftTitle = m[2].trim();
  const rightTitle = m[3].trim();
  const { main: rest, tail } = splitTailQuestion(m[4].trim());

  // Split each row starting at (A), (B), (C), (D) or A., B., C., D.
  const rowStarts = [...rest.matchAll(/(?:\(([A-E])\)|\b([A-E])\.)\s+/g)];
  if (rowStarts.length < 2) return null;

  const rows: Array<{ left: string; right: string }> = [];
  for (let i = 0; i < rowStarts.length; i++) {
    const startIdx = rowStarts[i].index ?? 0;
    const endIdx = i + 1 < rowStarts.length ? (rowStarts[i + 1].index ?? rest.length) : rest.length;
    const segment = rest.slice(startIdx, endIdx).trim();
    const pipeIdx = segment.indexOf('|');
    if (pipeIdx === -1) continue;
    const left = segment.slice(0, pipeIdx).trim();
    const right = segment.slice(pipeIdx + 1).trim();
    if (left && right) {
      rows.push({ left, right });
    }
  }

  if (rows.length < 2) return null;
  return { kind: 'pipe-match', lead, leftTitle, rightTitle, rows, tail };
}

function parseAssertionReason(src: string): ParsedQuestion | null {
  const re =
    /^(.*?)(Assertion(?:\s*\(A\))?|Statement\s*[-–]?\s*I\b|अभिकथन(?:\s*\(A\))?|कथन\s*\(?I\)?)\s*[:\-–.]\s*([\s\S]+?)\s*(Reason(?:\s*\(R\))?|Statement\s*[-–]?\s*II\b|कारण(?:\s*\(R\))?|तर्क(?:\s*\(R\))?|कथन\s*\(?II\)?)\s*[:\-–.]\s*([\s\S]+)$/i;
  const m = src.match(re);
  if (!m) return null;
  const lead = m[1].trim();
  const assertionLabel = m[2].trim();
  const assertionText = m[3].trim();
  const reasonLabel = m[4].trim();
  const { main: reasonText, tail } = splitTailQuestion(m[5].trim());
  if (assertionText.length < 6 || reasonText.length < 6) return null;
  return {
    kind: 'assertion-reason',
    lead,
    assertionLabel,
    assertionText,
    reasonLabel,
    reasonText,
    tail,
  };
}

function parseMatchList(src: string): ParsedQuestion | null {
  const re =
    /^(.*?)(List\s*[-–]?\s*(?:I|1|A)|Column\s*[-–]?\s*(?:I|1|A)|सूची\s*[-–]?\s*(?:I|1|क))\s*[:\-–]?\s*([\s\S]+?)\s*(List\s*[-–]?\s*(?:II|2|B)|Column\s*[-–]?\s*(?:II|2|B)|सूची\s*[-–]?\s*(?:II|2|ख))\s*[:\-–]?\s*([\s\S]+)$/i;
  const m = src.match(re);
  if (!m) return null;
  const lead = m[1].trim();
  const leftTitle = m[2].trim();
  const leftRaw = m[3].trim();
  const rightTitle = m[4].trim();
  const { main: rightRaw, tail } = splitTailQuestion(m[5].trim());
  // Guard against false positives like "the first list I saw"
  if (leftRaw.length < 6 || rightRaw.length < 6) return null;
  return { kind: 'match', lead, leftTitle, rightTitle, leftRaw, rightRaw, tail };
}

function tryExtractMarkers(
  src: string,
  markers: string[],
  mode: 'dot' | 'paren',
  tag: string
): ParsedQuestion | null {
  const positions: Array<{ badge: string; start: number; bodyStart: number }> = [];
  let cursor = 0;

  for (let i = 0; i < markers.length; i++) {
    const label = markers[i];
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern =
      mode === 'dot'
        ? i === 0
          ? `(?:^|[\\s:;\\n])(${escaped})\\.\\s+`
          : `(?:[\\s;।.\\n])(${escaped})\\.\\s+`
        : i === 0
          ? `(?:^|[\\s:;\\n])\\((${escaped})\\)\\s+`
          : `(?:[\\s;।.,\\n])\\((${escaped})\\)\\s+`;
    const re = new RegExp(pattern, 'g');
    re.lastIndex = cursor;
    const match = re.exec(src);
    if (!match) {
      if (i < 2) return null;
      break;
    }
    const tokenOffset = match[0].indexOf(mode === 'dot' ? label : `(${label})`);
    const start = match.index + tokenOffset;
    const bodyStart = match.index + match[0].length;
    positions.push({ badge: label, start, bodyStart });
    cursor = bodyStart;
  }

  if (positions.length < 2) return null;

  const lead = src.slice(0, positions[0].start).trim();
  if (
    lead.length > 0 &&
    !/[:\-–?\n]|statements?|combinations?|निम्नलिखित|कथन|consider|read|regarding|about|true|following|order|sequence/i.test(
      lead
    )
  ) {
    return null;
  }

  const rawItems: Array<{ badge: string; body: string }> = [];
  let tail = '';

  for (let i = 0; i < positions.length; i++) {
    const curr = positions[i];
    const end = i + 1 < positions.length ? positions[i + 1].start : src.length;
    const chunk = src.slice(curr.bodyStart, end).trim();
    if (i === positions.length - 1) {
      const split = splitTailQuestion(chunk);
      if (split.main.length < 4) return null;
      rawItems.push({ badge: curr.badge, body: split.main });
      tail = split.tail;
    } else {
      if (chunk.length < 4) return null;
      rawItems.push({ badge: curr.badge, body: chunk });
    }
  }

  const avgLen = rawItems.reduce((sum, it) => sum + it.body.length, 0) / rawItems.length;
  if (avgLen < 10) return null;

  return { kind: 'statements', tag, lead, items: rawItems, tail };
}

function parseStatements(src: string): ParsedQuestion | null {
  const isSeq = /\b(?:arrange|chronological|correct sequence|order of)\b/i.test(src);
  const tag = isSeq ? 'Sequence / Order' : 'Statements';
  return (
    tryExtractMarkers(src, ['A', 'B', 'C', 'D', 'E'], 'dot', tag) ||
    tryExtractMarkers(src, ['1', '2', '3', '4', '5'], 'dot', tag) ||
    tryExtractMarkers(src, ['I', 'II', 'III', 'IV', 'V'], 'dot', tag) ||
    tryExtractMarkers(src, ['i', 'ii', 'iii', 'iv', 'v'], 'paren', tag) ||
    tryExtractMarkers(src, ['1', '2', '3', '4', '5'], 'paren', tag) ||
    tryExtractMarkers(src, ['a', 'b', 'c', 'd', 'e'], 'paren', tag) ||
    tryExtractMarkers(src, ['A', 'B', 'C', 'D', 'E'], 'paren', tag) ||
    null
  );
}

function parsePassage(src: string): ParsedQuestion | null {
  const parts = src
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 2) return null;
  const last = parts[parts.length - 1];
  const context = parts.slice(0, -1).join('\n\n');
  if (context.length < 60 || last.length < 10) return null;
  return { kind: 'passage', context, question: last };
}

function parseMultiline(src: string): ParsedQuestion | null {
  const lines = src
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return null;
  return { kind: 'multiline', lines };
}

function parseLabeledStatements(src: string): ParsedQuestion | null {
  const re =
    /(?:^|[\s:?;.\n])((?:Statement|कथन)\s*[-–]?\s*(?:[1-5]|IV|III|II|I|V))\s*[:\-–.]\s+/gi;
  const matches = [...src.matchAll(re)];
  if (matches.length < 2) return null;

  const positions = matches.map((m) => {
    const label = m[1].trim();
    const tokenOffset = m[0].toLowerCase().indexOf(label.toLowerCase());
    const start = (m.index ?? 0) + Math.max(0, tokenOffset);
    const bodyStart = (m.index ?? 0) + m[0].length;
    return { label, start, bodyStart };
  });

  const lead = src.slice(0, positions[0].start).trim();
  const items: Array<{ badge: string; body: string }> = [];
  let tail = '';

  for (let i = 0; i < positions.length; i++) {
    const curr = positions[i];
    const end = i + 1 < positions.length ? positions[i + 1].start : src.length;
    const chunk = src.slice(curr.bodyStart, end).trim();
    if (i === positions.length - 1) {
      const split = splitTailQuestion(chunk);
      if (split.main.length < 4) return null;
      items.push({ badge: curr.label, body: split.main });
      tail = split.tail;
    } else {
      if (chunk.length < 4) return null;
      items.push({ badge: curr.label, body: chunk });
    }
  }

  return { kind: 'statements', tag: 'Statements', lead, items, tail };
}

function parseQuestionText(raw: string): ParsedQuestion {
  const text = String(raw || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .trim();

  if (!text) return { kind: 'standard', text: '' };

  return (
    parsePipeMatchTable(text) ||
    parseLabeledStatements(text) ||
    parseAssertionReason(text) ||
    parseStatements(text) ||
    parseMatchList(text) ||
    parsePassage(text) ||
    parseMultiline(text) || { kind: 'standard', text }
  );
}

export default function FormattedQuestionText({
  text,
  style,
  compact = false,
}: FormattedQuestionTextProps) {
  const { colors, radii, typography } = useChalkboardTheme();
  const parsed = useMemo(() => parseQuestionText(text), [text]);

  const headingFont = Platform.OS === 'web' ? typography.headingFamily : undefined;
  const baseFontSize = compact ? 15 : 16.5;
  const baseLineHeight = compact ? 22 : 24;

  if (parsed.kind === 'pipe-match') {
    return (
      <View style={styles.block}>
        {parsed.lead ? (
          <Text
            style={[
              styles.lead,
              { color: colors.text, fontFamily: headingFont, fontSize: baseFontSize - 0.5, lineHeight: baseLineHeight - 1 },
              style,
            ]}
          >
            {parsed.lead}
          </Text>
        ) : null}

        <View
          style={[
            styles.tableWrap,
            { borderColor: colors.line, borderRadius: radii.button, backgroundColor: colors.surface2 },
          ]}
        >
          <View
            style={[
              styles.tableRow,
              styles.tableHeaderRow,
              { borderBottomColor: colors.line, backgroundColor: colors.surface },
            ]}
          >
            <Text style={[styles.tableHeaderCell, styles.tableLeftCell, { color: colors.accent, borderRightColor: colors.line }]}>
              {parsed.leftTitle}
            </Text>
            <Text style={[styles.tableHeaderCell, styles.tableRightCell, { color: colors.accent }]}>
              {parsed.rightTitle}
            </Text>
          </View>
          {parsed.rows.map((row, idx) => (
            <View
              key={idx}
              style={[
                styles.tableRow,
                idx < parsed.rows.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.line },
              ]}
            >
              <Text
                style={[
                  styles.tableCell,
                  styles.tableLeftCell,
                  { color: colors.text, borderRightColor: colors.line, fontSize: baseFontSize - 2, lineHeight: baseLineHeight - 3 },
                ]}
              >
                {row.left}
              </Text>
              <Text
                style={[
                  styles.tableCell,
                  styles.tableRightCell,
                  { color: colors.text, fontSize: baseFontSize - 2, lineHeight: baseLineHeight - 3 },
                ]}
              >
                {row.right}
              </Text>
            </View>
          ))}
        </View>

        {parsed.tail ? (
          <Text
            style={[
              styles.tail,
              { color: colors.text, fontFamily: headingFont, fontSize: baseFontSize - 0.5, lineHeight: baseLineHeight - 1 },
              style,
            ]}
          >
            {parsed.tail}
          </Text>
        ) : null}
      </View>
    );
  }

  if (parsed.kind === 'assertion-reason') {
    const isStatementPair = /statement|कथन/i.test(parsed.assertionLabel);
    return (
      <View style={styles.block}>
        {parsed.lead ? (
          <Text
            style={[
              styles.lead,
              { color: colors.text, fontFamily: headingFont, fontSize: baseFontSize - 1, lineHeight: baseLineHeight - 1 },
              style,
            ]}
          >
            {parsed.lead}
          </Text>
        ) : null}

        <View
          style={[
            styles.statementCard,
            {
              backgroundColor: colors.surface2,
              borderColor: colors.line,
              borderLeftColor: colors.accent,
              borderLeftWidth: 3.5,
              borderRadius: radii.button,
            },
          ]}
        >
          <View style={[styles.typeBadge, { backgroundColor: colors.accent }]}>
            <Text style={[styles.typeBadgeText, { color: colors.accentText }]}>
              {parsed.assertionLabel}
            </Text>
          </View>
          <Text style={[styles.statementBody, { color: colors.text, fontSize: baseFontSize - 1.5, lineHeight: baseLineHeight - 2 }]}>
            {parsed.assertionText}
          </Text>
        </View>

        <View
          style={[
            styles.statementCard,
            {
              backgroundColor: colors.surface2,
              borderColor: colors.line,
              borderLeftColor: isStatementPair ? colors.accent : colors.muted,
              borderLeftWidth: 3.5,
              borderRadius: radii.button,
            },
          ]}
        >
          <View style={[styles.typeBadge, { backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1 }]}>
            <Text style={[styles.typeBadgeText, { color: colors.text }]}>
              {parsed.reasonLabel}
            </Text>
          </View>
          <Text style={[styles.statementBody, { color: colors.text, fontSize: baseFontSize - 1.5, lineHeight: baseLineHeight - 2 }]}>
            {parsed.reasonText}
          </Text>
        </View>

        {parsed.tail ? (
          <Text
            style={[
              styles.tail,
              { color: colors.text, fontFamily: headingFont, fontSize: baseFontSize - 0.5, lineHeight: baseLineHeight - 1 },
              style,
            ]}
          >
            {parsed.tail}
          </Text>
        ) : null}
      </View>
    );
  }

  if (parsed.kind === 'statements') {
    return (
      <View style={styles.block}>
        {parsed.lead ? (
          <Text
            style={[
              styles.lead,
              { color: colors.text, fontFamily: headingFont, fontSize: baseFontSize, lineHeight: baseLineHeight },
              style,
            ]}
          >
            {parsed.lead}
          </Text>
        ) : null}

        <View style={styles.statementList}>
          {parsed.items.map((item) => (
            <View
              key={item.badge}
              style={[
                styles.statementRow,
                {
                  backgroundColor: colors.surface2,
                  borderColor: colors.line,
                  borderRadius: radii.button,
                },
              ]}
            >
              <View
                style={[
                  styles.badgeCircle,
                  { backgroundColor: colors.surface, borderColor: colors.accent },
                ]}
              >
                <Text style={[styles.badgeText, { color: colors.text }]}>{item.badge}</Text>
              </View>
              <Text
                style={[
                  styles.statementBody,
                  { color: colors.text, fontSize: baseFontSize - 1.5, lineHeight: baseLineHeight - 2 },
                ]}
              >
                {item.body}
              </Text>
            </View>
          ))}
        </View>

        {parsed.tail ? (
          <Text
            style={[
              styles.tail,
              { color: colors.text, fontFamily: headingFont, fontSize: baseFontSize - 0.5, lineHeight: baseLineHeight - 1 },
              style,
            ]}
          >
            {parsed.tail}
          </Text>
        ) : null}
      </View>
    );
  }

  if (parsed.kind === 'match') {
    return (
      <View style={styles.block}>
        {parsed.lead ? (
          <Text
            style={[
              styles.lead,
              { color: colors.text, fontFamily: headingFont, fontSize: baseFontSize, lineHeight: baseLineHeight },
              style,
            ]}
          >
            {parsed.lead}
          </Text>
        ) : null}

        <View style={styles.matchWrap}>
          <View
            style={[
              styles.matchBox,
              { backgroundColor: colors.surface2, borderColor: colors.line, borderRadius: radii.button },
            ]}
          >
            <Text style={[styles.matchHeader, { color: colors.accent }]}>{parsed.leftTitle}</Text>
            <Text style={[styles.statementBody, { color: colors.text, fontSize: baseFontSize - 1.5, lineHeight: baseLineHeight - 2 }]}>
              {parsed.leftRaw}
            </Text>
          </View>
          <View
            style={[
              styles.matchBox,
              { backgroundColor: colors.surface2, borderColor: colors.line, borderRadius: radii.button },
            ]}
          >
            <Text style={[styles.matchHeader, { color: colors.accent }]}>{parsed.rightTitle}</Text>
            <Text style={[styles.statementBody, { color: colors.text, fontSize: baseFontSize - 1.5, lineHeight: baseLineHeight - 2 }]}>
              {parsed.rightRaw}
            </Text>
          </View>
        </View>

        {parsed.tail ? (
          <Text
            style={[
              styles.tail,
              { color: colors.text, fontFamily: headingFont, fontSize: baseFontSize - 0.5, lineHeight: baseLineHeight - 1 },
              style,
            ]}
          >
            {parsed.tail}
          </Text>
        ) : null}
      </View>
    );
  }

  if (parsed.kind === 'passage') {
    return (
      <View style={styles.block}>
        <View
          style={[
            styles.passageBox,
            { backgroundColor: colors.surface2, borderColor: colors.line, borderRadius: radii.button },
          ]}
        >
          <Text style={[styles.statementBody, { color: colors.muted, fontSize: baseFontSize - 2, lineHeight: baseLineHeight - 2 }]}>
            {parsed.context}
          </Text>
        </View>
        <Text
          style={[
            styles.tail,
            { color: colors.text, fontFamily: headingFont, fontSize: baseFontSize, lineHeight: baseLineHeight },
            style,
          ]}
        >
          {parsed.question}
        </Text>
      </View>
    );
  }

  if (parsed.kind === 'multiline') {
    return (
      <View style={{ gap: 6 }}>
        {parsed.lines.map((line, i) => (
          <Text
            key={i}
            style={[
              {
                color: colors.text,
                fontFamily: headingFont,
                fontSize: i === 0 ? baseFontSize : baseFontSize - 1,
                lineHeight: i === 0 ? baseLineHeight : baseLineHeight - 1,
                fontWeight: i === 0 || i === parsed.lines.length - 1 ? '700' : '500',
              },
              style,
            ]}
          >
            {line}
          </Text>
        ))}
      </View>
    );
  }

  // Highlight fill-in-the-blank underscores (e.g., "____") inside standard questions
  if (/_{3,}/.test(parsed.text)) {
    const parts = parsed.text.split(/(_{3,})/g);
    return (
      <Text
        style={[
          {
            color: colors.text,
            fontFamily: headingFont,
            fontSize: baseFontSize,
            lineHeight: baseLineHeight,
            fontWeight: '600',
          },
          style,
        ]}
      >
        {parts.map((part, idx) =>
          /^_{3,}$/.test(part) ? (
            <Text
              key={idx}
              style={{
                color: colors.accent,
                fontWeight: '800',
                letterSpacing: 1,
                textDecorationLine: 'underline',
              }}
            >
              {'  ______  '}
            </Text>
          ) : (
            part
          )
        )}
      </Text>
    );
  }

  return (
    <Text
      style={[
        {
          color: colors.text,
          fontFamily: headingFont,
          fontSize: baseFontSize,
          lineHeight: baseLineHeight,
          fontWeight: '600',
        },
        style,
      ]}
    >
      {parsed.text}
    </Text>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: 10,
  },
  lead: {
    fontWeight: '700',
  },
  tableWrap: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  tableHeaderRow: {
    borderBottomWidth: 1,
  },
  tableHeaderCell: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  tableCell: {
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontWeight: '500',
  },
  tableLeftCell: {
    width: '44%',
    borderRightWidth: 1,
  },
  tableRightCell: {
    flex: 1,
    flexShrink: 1,
  },
  statementList: {
    gap: 8,
  },
  statementRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderWidth: 1,
  },
  badgeCircle: {
    minWidth: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    marginTop: 1,
    flexShrink: 0,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  statementCard: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    gap: 6,
  },
  typeBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  typeBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  statementBody: {
    flex: 1,
    flexShrink: 1,
    fontWeight: '500',
  },
  matchWrap: {
    gap: 8,
  },
  matchBox: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 4,
  },
  matchHeader: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  passageBox: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  tail: {
    fontWeight: '700',
    marginTop: 2,
  },
});
