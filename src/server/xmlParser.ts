export interface XmlNode {
  tag: string;
  attributes: Record<string, string>;
  children: XmlNode[];
  textParts: string[];
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function parseAttributes(attrText: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(attrText)) !== null) {
    attrs[match[1]] = decodeXmlEntities(match[2] ?? match[3] ?? '');
  }
  return attrs;
}

export function parseXmlAst(rawXml: string): XmlNode | null {
  const cdataPlaceholders: string[] = [];
  let cleaned = rawXml
    .replace(/^\uFEFF/, '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, inner) => {
      const idx = cdataPlaceholders.length;
      cdataPlaceholders.push(inner);
      return `__CC_CDATA_${idx}__`;
    })
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '');

  const restoreCdata = (val: string) =>
    val.replace(/__CC_CDATA_(\d+)__/g, (_, i) => cdataPlaceholders[Number(i)] ?? '');

  const rootWrapper: XmlNode = { tag: '__root__', attributes: {}, children: [], textParts: [] };
  const stack: XmlNode[] = [rootWrapper];

  const tokenRe = /<(\/?)([A-Za-z_][\w:.-]*)([^>]*?)(\/?)>/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(cleaned)) !== null) {
    const textChunk = cleaned.slice(lastIndex, match.index);
    if (textChunk.trim()) {
      stack[stack.length - 1].textParts.push(decodeXmlEntities(restoreCdata(textChunk)));
    }
    lastIndex = tokenRe.lastIndex;

    const isClosing = match[1] === '/';
    const tag = match[2];
    const attrText = match[3] || '';
    const isSelfClosing = match[4] === '/';

    if (isClosing) {
      // Pop back to matching tag (tolerant to minor mismatches)
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].tag === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }

    const node: XmlNode = {
      tag,
      attributes: parseAttributes(attrText),
      children: [],
      textParts: [],
    };
    stack[stack.length - 1].children.push(node);
    if (!isSelfClosing) {
      stack.push(node);
    }
  }

  return rootWrapper.children[0] ?? null;
}

function xmlNodeToJs(node: XmlNode): unknown {
  const text = node.textParts.join(' ').trim();
  const hasAttrs = Object.keys(node.attributes).length > 0;

  if (node.children.length === 0) {
    if (!hasAttrs) {
      return text;
    }
    const obj: Record<string, unknown> = { ...node.attributes };
    if (text) {
      obj['#text'] = text;
    }
    return obj;
  }

  const result: Record<string, unknown> = { ...node.attributes };
  for (const child of node.children) {
    const val = xmlNodeToJs(child);
    if (Object.prototype.hasOwnProperty.call(result, child.tag)) {
      const existing = result[child.tag];
      if (Array.isArray(existing)) {
        existing.push(val);
      } else {
        result[child.tag] = [existing, val];
      }
    } else {
      result[child.tag] = val;
    }
  }

  if (text) {
    result['#text'] = text;
  }
  return result;
}

export function flattenRecord(
  value: unknown,
  prefix = '',
  out: Record<string, unknown> = {}
): Record<string, unknown> {
  if (value === null || value === undefined) {
    if (prefix) out[prefix] = '';
    return out;
  }
  if (typeof value !== 'object') {
    if (prefix) out[prefix] = value;
    return out;
  }
  if (Array.isArray(value)) {
    if (prefix) {
      out[prefix] = value.every((v) => v === null || typeof v !== 'object')
        ? value.join(', ')
        : JSON.stringify(value);
    }
    return out;
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0 && prefix) {
    out[prefix] = '';
    return out;
  }
  for (const [k, v] of entries) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      flattenRecord(v, key, out);
    } else if (Array.isArray(v)) {
      out[key] = v.every((item) => item === null || typeof item !== 'object')
        ? v.join(', ')
        : JSON.stringify(v);
    } else {
      out[key] = v;
    }
  }
  return out;
}

function findPrimaryArray(obj: unknown, depth = 0): unknown[] | null {
  if (depth > 4 || obj === null || obj === undefined) return null;
  if (Array.isArray(obj)) {
    return obj.length > 0 ? obj : null;
  }
  if (typeof obj === 'object') {
    for (const val of Object.values(obj as Record<string, unknown>)) {
      if (Array.isArray(val) && val.length > 0) {
        return val;
      }
    }
    for (const val of Object.values(obj as Record<string, unknown>)) {
      const nested = findPrimaryArray(val, depth + 1);
      if (nested) return nested;
    }
  }
  return null;
}

export function parseXmlForSpreadsheet(rawXml: string): {
  structured: unknown;
  rows: Array<Record<string, unknown>>;
} {
  const ast = parseXmlAst(rawXml);
  if (!ast) {
    return { structured: {}, rows: [] };
  }

  // Backward-compatible roundtrip format: <dataset><row>...</row></dataset>
  if (
    ast.tag === 'dataset' &&
    ast.children.length > 0 &&
    ast.children.every((c) => c.tag === 'row')
  ) {
    const rows = ast.children.map((rowNode) => {
      const val = xmlNodeToJs(rowNode);
      return val && typeof val === 'object' && !Array.isArray(val)
        ? (val as Record<string, unknown>)
        : { value: val };
    });
    return { structured: rows, rows };
  }

  const rootValue = xmlNodeToJs(ast);
  const structured = { [ast.tag]: rootValue };

  const primaryArray = findPrimaryArray(rootValue);
  if (primaryArray && primaryArray.length > 0) {
    const rows = primaryArray.map((item) =>
      item !== null && typeof item === 'object' && !Array.isArray(item)
        ? flattenRecord(item)
        : { value: item }
    );
    return { structured, rows };
  }

  if (rootValue !== null && typeof rootValue === 'object' && !Array.isArray(rootValue)) {
    return { structured, rows: [flattenRecord(rootValue)] };
  }

  return { structured, rows: [{ [ast.tag]: rootValue }] };
}
