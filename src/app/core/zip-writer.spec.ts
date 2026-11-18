import { readZip } from '../mocks/zip';
import { crc32, createZip } from './zip-writer';

describe('createZip', () => {
  it('computes the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('writes an archive the upload reader accepts, with one skill folder', async () => {
    const zip = createZip([
      { path: 'my-skill/SKILL.md', data: '---\nname: my-skill\n---\n# שלום' },
      { path: 'my-skill/references/a.md', data: 'ref' },
    ]);
    const entries = await readZip(zip);
    const dec = new TextDecoder();
    expect(entries.map((e) => [e.path, dec.decode(e.bytes)])).toEqual([
      ['my-skill/SKILL.md', '---\nname: my-skill\n---\n# שלום'],
      ['my-skill/references/a.md', 'ref'],
    ]);
  });
});
