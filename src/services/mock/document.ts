import { render } from '../../domain/template';
import type { DocumentRequest, DocumentService, RosterRow } from '../types';
import { backend, wait } from './backend';

const findRow = (rows: RosterRow[], req: DocumentRequest) =>
  rows.find((r) => r.applicationId === req.applicationId) ?? rows.find((r) => r.key === req.rowKey);
const buildCells = (req: DocumentRequest) => Object.fromEntries(req.config.mappings.map((m) => [m.column, req.tokens[m.source] || '—']));

export const mockDocument: DocumentService = {
  async preview(req) {
    await wait(350);
    const { roster } = backend.read();
    const row = findRow(roster.rows, req);
    return {
      isNew: !row, pageVersion: roster.version, summary: render(req.config.template, req.tokens),
      changes: Object.entries(buildCells(req)).map(([column, after]) => {
        const before = row?.cells[column] ?? '';
        return { column, before, after, changed: before !== after };
      }),
    };
  },
  async update(req) {
    await wait(1000);
    backend.write((d) => {
      const row = findRow(d.roster.rows, req);
      const next: RosterRow = { key: row?.key ?? req.rowKey, applicationId: req.applicationId, cells: { ...row?.cells, ...buildCells(req) }, note: render(req.config.template, req.tokens) };
      if (row) Object.assign(row, next); else d.roster.rows.unshift(next);
      d.roster.version += 1;
    });
    return { ok: true, data: { pageVersion: backend.read().roster.version, url: req.config.pageUrl, updatedAt: new Date().toISOString() } };
  },
  async getPage() { return structuredClone(backend.read().roster); },
};
