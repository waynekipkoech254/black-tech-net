// BLACK TECH NET - binary-safe multipart/form-data parser (RFC 7578 subset).
// Returns { fields: {name: string}, files: [{field, filename, contentType, data: Buffer}] }.

export function parseMultipart(buf, contentTypeHeader) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(String(contentTypeHeader || ''));
  if (!m) throw new Error('Missing multipart boundary');
  const boundary = (m[1] || m[2]).trim();
  const delim = Buffer.from(`--${boundary}`);
  const CRLFCRLF = Buffer.from('\r\n\r\n');

  const fields = {};
  const files = [];

  let pos = buf.indexOf(delim);
  if (pos === -1) throw new Error('Malformed multipart body');

  // Parts loop. Each part: --boundary CRLF headers CRLF CRLF data CRLF --boundary
  for (let guard = 0; guard < 200; guard++) {
    let cursor = pos + delim.length;

    // Closing delimiter "--boundary--"?
    if (buf[cursor] === 0x2d && buf[cursor + 1] === 0x2d) break;

    // Skip CRLF after delimiter
    if (buf[cursor] === 0x0d && buf[cursor + 1] === 0x0a) cursor += 2;

    const headerEnd = buf.indexOf(CRLFCRLF, cursor);
    if (headerEnd === -1) break;
    const nextDelim = buf.indexOf(delim, headerEnd + 4);
    if (nextDelim === -1) break;

    // Part data ends 2 bytes before the next delimiter (strip trailing CRLF)
    const data = buf.slice(headerEnd + 4, nextDelim - 2);

    const headerBlock = buf.slice(cursor, headerEnd).toString('utf8');
    const headers = {};
    for (const line of headerBlock.split('\r\n')) {
      const i = line.indexOf(':');
      if (i > 0) headers[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
    }
    const cd = headers['content-disposition'] || '';
    const nameMatch = /name="((?:[^"\\]|\\.)*)"/.exec(cd);
    const fileMatch = /filename="((?:[^"\\]|\\.)*)"/.exec(cd);
    const field = nameMatch ? nameMatch[1].replace(/\\"/g, '"') : null;
    if (!field) { pos = nextDelim; continue; }

    if (fileMatch) {
      const filename = fileMatch[1].replace(/\\"/g, '"').trim();
      // Browsers send filename="" for untouched file inputs - ignore those.
      if (filename && data.length > 0) {
        files.push({
          field,
          filename,
          contentType: headers['content-type'] || 'application/octet-stream',
          data
        });
      }
    } else {
      fields[field] = data.toString('utf8');
    }
    pos = nextDelim;
  }

  return { fields, files };
}
