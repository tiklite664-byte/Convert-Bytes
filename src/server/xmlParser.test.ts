import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as yaml from 'js-yaml';
import * as XLSXNamespace from 'xlsx';
import { parseXmlAst, parseXmlForSpreadsheet } from './xmlParser';
import { runRealConversion } from './converter';

const XLSX = (XLSXNamespace as unknown as { default?: typeof XLSXNamespace }).default || XLSXNamespace;
const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-xml-test-'));

test('parseXmlForSpreadsheet handles nested catalog XML instead of returning []', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<catalog company="Atlas &amp; Co">
  <!-- First book -->
  <book id="bk101" lang="en">
    <author>Gambardella, Matthew</author>
    <title>XML Developer's Guide</title>
    <price currency="USD">44.95</price>
  </book>
  <book id="bk102" lang="en">
    <author>Ralls, Kim</author>
    <title>Midnight Rain</title>
    <price currency="USD">5.95</price>
  </book>
</catalog>`;

  const parsed = parseXmlForSpreadsheet(xml);
  assert.ok(parsed.structured && typeof parsed.structured === 'object');
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].id, 'bk101');
  assert.equal(parsed.rows[0].author, 'Gambardella, Matthew');
  assert.equal(parsed.rows[0]['price.#text'], '44.95');
  assert.equal(parsed.rows[0]['price.currency'], 'USD');
});

test('parseXmlForSpreadsheet handles self-closing tags, CDATA, comments, entities, and single-root objects', () => {
  const selfClosingXml = `<users>
  <user id="1" name="Nadia" role="admin" />
  <user id="2" name="Karim" role="editor" />
</users>`;
  const usersParsed = parseXmlForSpreadsheet(selfClosingXml);
  assert.equal(usersParsed.rows.length, 2);
  assert.equal(usersParsed.rows[1].name, 'Karim');
  assert.equal(usersParsed.rows[1].role, 'editor');

  const singleXml = `<?xml version="1.0"?>
<note priority="high">
  <to>Tove &amp; Team</to>
  <body><![CDATA[Raw <tags> & payload]]></body>
</note>`;
  const noteParsed = parseXmlForSpreadsheet(singleXml);
  assert.equal(noteParsed.rows.length, 1);
  assert.equal(noteParsed.rows[0].priority, 'high');
  assert.equal(noteParsed.rows[0].to, 'Tove & Team');
  assert.equal(noteParsed.rows[0].body, 'Raw <tags> & payload');

  const ast = parseXmlAst(singleXml);
  assert.equal(ast?.tag, 'note');
});

test('parseXmlForSpreadsheet preserves backward-compatible <dataset><row>...</row></dataset> structure', () => {
  const legacyXml = `<?xml version="1.0" encoding="UTF-8"?>
<dataset>
  <row>
    <Quarter>Q1-2026</Quarter>
    <Region>EU-Central</Region>
  </row>
  <row>
    <Quarter>Q2-2026</Quarter>
    <Region>US-East</Region>
  </row>
</dataset>`;

  const parsed = parseXmlForSpreadsheet(legacyXml);
  assert.equal(Array.isArray(parsed.structured), true);
  assert.equal((parsed.structured as Array<Record<string, unknown>>).length, 2);
  assert.equal(parsed.rows[0].Quarter, 'Q1-2026');
  assert.equal(parsed.rows[1].Region, 'US-East');
});

test('runRealConversion converts non-<row> XML -> JSON, YAML, CSV, and XLSX with real data', async () => {
  const xmlPath = path.join(tmpOut, 'orders.xml');
  fs.writeFileSync(
    xmlPath,
    `<?xml version="1.0" encoding="UTF-8"?>
<orders>
  <order id="1001" status="paid">
    <customer>Amina</customer>
    <total>129.50</total>
  </order>
  <order id="1002" status="pending">
    <customer>Youssef</customer>
    <total>84.00</total>
  </order>
</orders>`,
    'utf8'
  );

  // XML -> JSON
  const jsonRes = await runRealConversion(xmlPath, tmpOut, 'orders.xml', 'XML', 'JSON');
  const jsonObj = JSON.parse(fs.readFileSync(jsonRes.outputPath, 'utf8')) as {
    orders: { order: Array<{ id: string; customer: string; total: string }> };
  };
  assert.ok(Array.isArray(jsonObj.orders.order));
  assert.equal(jsonObj.orders.order.length, 2);
  assert.equal(jsonObj.orders.order[0].customer, 'Amina');
  assert.equal(jsonObj.orders.order[1].id, '1002');

  // XML -> YAML
  const yamlRes = await runRealConversion(xmlPath, tmpOut, 'orders.xml', 'XML', 'YAML');
  const yamlObj = yaml.load(fs.readFileSync(yamlRes.outputPath, 'utf8')) as {
    orders: { order: Array<{ customer: string }> };
  };
  assert.equal(yamlObj.orders.order[1].customer, 'Youssef');

  // XML -> CSV
  const csvRes = await runRealConversion(xmlPath, tmpOut, 'orders.xml', 'XML', 'CSV');
  const csvText = fs.readFileSync(csvRes.outputPath, 'utf8');
  assert.match(csvText, /Amina/);
  assert.match(csvText, /129\.50/);

  // XML -> XLSX
  const xlsxRes = await runRealConversion(xmlPath, tmpOut, 'orders.xml', 'XML', 'XLSX');
  const wb = XLSX.read(fs.readFileSync(xlsxRes.outputPath));
  const sheetRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]]);
  assert.equal(sheetRows.length, 2);
  assert.equal(sheetRows[0].customer, 'Amina');
});
