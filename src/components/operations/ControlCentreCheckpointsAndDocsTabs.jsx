import React from 'react';
import { Link } from 'react-router-dom';
import { Search, Download, Printer, Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { downloadCsv } from '@/lib/csvExport';
import {
  MASTER_17_AUDIT_CATEGORIES,
  MASTER_98_DOCUMENTS,
} from '@/lib/masterControlAndAuditData';

export function MasterAudit356Tab({
  evidencedCount,
  selectedCat,
  setSelectedCat,
  chkSearch,
  setChkSearch,
  chkFilter,
  setChkFilter,
  filteredCheckpoints,
  handleCreateCheckpointTask,
}) {
  return (
    <div className="p-3 space-y-2.5 bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[#0A2B6D]/30 bg-card p-2.5">
        <div>
          <h3 className="text-xs font-black uppercase tracking-wider text-purple-950">
            Section 4 — Master Compliance Audit: All 17 Categories &amp; 356 Individual Checkpoints (CHK-001 to CHK-356)
          </h3>
          <p className="text-xs font-semibold text-muted-foreground">
            Catalogue references only. Register counts do not establish checkpoint-specific evidence, applicability or compliance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline">
            {evidencedCount} verified in this catalogue
          </Badge>
          <Badge className="bg-amber-600 text-white text-xs">
            {356 - evidencedCount} require individual review
          </Badge>
        </div>
      </div>

      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => setSelectedCat('ALL')}
          className={`rounded-lg border px-2 py-1 text-xs font-black ${
            selectedCat === 'ALL'
              ? 'border-[#5A00D6] bg-[#5A00D6] text-white'
              : 'border-purple-300 bg-card text-purple-950 hover:bg-purple-50'
          }`}
        >
          All 17 Categories (356)
        </button>
        {MASTER_17_AUDIT_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCat(cat.id)}
            className={`rounded-lg border px-2 py-1 text-xs font-black ${
              selectedCat === cat.id
                ? 'border-[#A100FF] bg-[#A100FF] text-white'
                : 'border-purple-200 bg-card text-foreground hover:bg-purple-50'
            }`}
          >
            {cat.id}: {cat.title.slice(0, 26)} ({cat.checkpointCount})
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-purple-700" />
          <Input aria-label="Search 356 checkpoints by ID (e.g. CHK-001), subject, legislation, or required doc (DOC-001)"
            value={chkSearch}
            onChange={(e) => setChkSearch(e.target.value)}
            placeholder="Search 356 checkpoints by ID (e.g. CHK-001), subject, legislation, or required doc (DOC-001)..."
            className="h-9 pl-8 text-xs"
          />
        </div>
        <div className="flex items-center gap-1">
          {[
            ['ALL', `All (${filteredCheckpoints.length})`],
            ['RECORDS', 'Register records available'],
            ['GAP', 'Empty or unknown register count'],
          ].map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setChkFilter(val)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-black ${
                chkFilter === val
                  ? 'border-[#0072FF] bg-[#0072FF] text-white'
                  : 'border-purple-300 bg-card text-purple-950'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-h-[420px] overflow-auto rounded-xl border-2 border-[#5A00D6]">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="static lg:static top-0 z-10 text-white" style={{ background: 'var(--header-gradient)' }}>
            <tr>
              <th className="p-1.5 font-black text-white">ID</th>
              <th className="p-1.5 font-black text-white">Category</th>
              <th className="p-1.5 font-black text-white">Checkpoint Subject &amp; Legislation</th>
              <th className="p-1.5 font-black text-white">Req. Doc</th>
              <th className="p-1.5 font-black text-white">Operational Evidence</th>
              <th className="p-1.5 font-black text-white">Assessment Status</th>
              <th className="p-1.5 font-black text-white">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-purple-200 bg-card">
            {filteredCheckpoints.map((chk) => {
              const evidenced =
                chk.hasOperationalEvidence;
              return (
                <tr key={chk.id} className="hover:bg-purple-50/60">
                  <td className="p-1.5 font-mono font-black text-foreground whitespace-nowrap">
                    {chk.id}
                  </td>
                  <td className="p-1.5 font-bold text-muted-foreground">
                    <span className="rounded bg-purple-100 px-1.5 py-0.5 text-xs font-black text-foreground">
                      {chk.categoryId}
                    </span>
                  </td>
                  <td className="p-1.5">
                    <div className="font-black text-foreground">{chk.subject}</div>
                    <div className="text-xs font-semibold text-blue-700">{chk.legislation}</div>
                  </td>
                  <td className="p-1.5 font-mono font-black text-purple-700 whitespace-nowrap">
                    {chk.requiredDocCode}
                  </td>
                  <td className="p-1.5">
                    <div className="font-bold text-foreground">
                      Register: <span className="uppercase">{chk.evidenceEntity}</span> ({chk.evidenceCount ?? 'unavailable'} register records)
                    </div>
                    <div className="text-xs text-muted-foreground">{chk.gapIdentified}</div>
                  </td>
                  <td className="p-1.5">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-black text-white ${
                        evidenced ? 'bg-emerald-600' : 'bg-amber-700'
                      }`}
                    >
                      {chk.assessmentResult}
                    </span>
                  </td>
                  <td className="p-1.5 whitespace-nowrap">
                    <div className="flex items-center gap-1">
                      <Link to="/evidence" className="inline-flex h-8 items-center rounded-md border border-border px-2 text-xs font-medium">Review evidence</Link>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleCreateCheckpointTask(chk)}
                        className="h-8 border-[#A100FF] px-2 text-xs font-black text-muted-foreground hover:bg-purple-50"
                      >
                        + Corrective Task
                      </Button>
                      <Link
                        to={chk.route}
                        className="inline-flex h-8 items-center rounded border border-blue-600 px-1.5 text-xs font-black text-blue-800"
                      >
                        Register
                      </Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function DocumentControl98Tab({
  docSearch,
  setDocSearch,
  docCatFilter,
  setDocCatFilter,
  previewDoc,
  setPreviewDoc,
  filtered98Docs,
  handleDownloadWordDoc,
  handleFileDocToPolicyRegister,
}) {
  return (
    <div className="p-3 space-y-2.5 bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[#0A2B6D]/30 bg-card p-2.5">
        <div>
          <h3 className="text-xs font-black uppercase tracking-wider text-foreground">
            Master document catalogue · 98 draft templates
          </h3>
          <p className="text-xs font-semibold text-foreground">
            Proposed checkpoint references. Templates require completed content, applicability review and authorised approval.
          </p>
        </div>
        <Button
          size="sm"
          onClick={() =>
            downloadCsv(
              'master-document-control-register-98.csv',
              [
                { key: 'code', label: 'Doc Code' },
                { key: 'docNumber', label: 'Controlled Number' },
                { key: 'categoryId', label: 'Audit Category' },
                { key: 'title', label: 'Document Title' },
                { key: 'docType', label: 'Type' },
                { key: 'version', label: 'Version' },
                { key: 'issueDate', label: 'Issue Date' },
                { key: 'reviewDate', label: 'Review Date' },
                { key: 'approvedBy', label: 'Approved By' },
                { key: 'status', label: 'Status' },
                { key: 'audience', label: 'Audience' },
              ],
              MASTER_98_DOCUMENTS
            )
          }
          className="h-9 bg-[#FF2E9A] px-2.5 text-sm font-black text-white hover:bg-amber-700"
        >
          <Download className="mr-1 h-3 w-3" />
          Export 98-Doc Master Register (Excel/CSV)
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-purple-700" />
          <Input aria-label="Search 98 draft templates by code (DOC-001), number (CHR-2026-001), title, or type"
            value={docSearch}
            onChange={(e) => setDocSearch(e.target.value)}
            placeholder="Search 98 draft templates by code (DOC-001), number (CHR-2026-001), title, or type..."
            className="h-9 pl-8 text-xs"
          />
        </div>
        <select
          value={docCatFilter}
          onChange={(e) => setDocCatFilter(e.target.value)}
          className="h-9 rounded-md border border-purple-300 bg-card px-2 text-xs font-bold text-foreground"
        >
          <option value="ALL">All 17 Audit Categories ({MASTER_98_DOCUMENTS.length} Docs)</option>
          {MASTER_17_AUDIT_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.id}: {c.title}
            </option>
          ))}
        </select>
      </div>

      {previewDoc && (
        <div className="rounded-xl border-4 border-[#A100FF] bg-card p-3 shadow-lg space-y-2">
          <div className="border-t-8 border-[#0072FF] bg-purple-50 p-2.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs font-black uppercase tracking-wider text-purple-700">
                DRAFT TEMPLATE PREVIEW — NOT APPROVED · {previewDoc.docNumber}
              </span>
              <h4 className="text-sm font-black text-foreground">
                {previewDoc.code}: {previewDoc.title}
              </h4>
              <p className="text-xs font-bold text-blue-700">
                Version: {previewDoc.version} · Issue: {previewDoc.issueDate || 'Not issued'} · Review: {previewDoc.reviewDate || 'Not set'} · Approved By: {previewDoc.approvedBy || 'Not recorded'}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                onClick={() => handleDownloadWordDoc(previewDoc)}
                className="h-9 bg-[#0072FF] px-2.5 text-xs font-black text-white"
              >
                <Download className="mr-1 h-3 w-3" /> Word (.doc)
              </Button>
              <Button
                size="sm"
                onClick={() => window.print()}
                className="h-9 bg-[#A100FF] px-2.5 text-xs font-black text-white"
              >
                <Printer className="mr-1 h-3 w-3" /> Print / Save PDF
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPreviewDoc(null)}
                className="h-9 px-2 text-xs font-black"
              >
                Close
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-sm">
            <div className="rounded-lg border border-purple-200 p-2">
              <div className="font-black text-muted-foreground uppercase">1. Subject &amp; Purpose</div>
              <p className="mt-0.5 text-foreground">{previewDoc.purpose}</p>
            </div>
            <div className="rounded-lg border border-purple-200 p-2">
              <div className="font-black text-muted-foreground uppercase">2. Procedures &amp; Responsibilities</div>
              <p className="mt-0.5 text-foreground">{previewDoc.responsibilities}</p>
            </div>
            <div className="rounded-lg border border-purple-200 p-2">
              <div className="font-black text-muted-foreground uppercase">3. Proposed checkpoint references</div>
              <p className="mt-0.5 font-mono font-bold text-blue-700">
                {previewDoc.linkedCheckpoints.join(', ')}
              </p>
              <p className="mt-1 text-muted-foreground">{previewDoc.requiredFields}</p>
            </div>
          </div>
        </div>
      )}

      <div className="max-h-[420px] overflow-auto rounded-xl border-2 border-[#FF2E9A]">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="static lg:static top-0 z-10 text-white" style={{ background: 'var(--header-gradient)' }}>
            <tr>
              <th className="p-1.5 font-black text-white">Code</th>
              <th className="p-1.5 font-black text-white">Doc Number</th>
              <th className="p-1.5 font-black text-white">Template title</th>
              <th className="p-1.5 font-black text-white">Type / Audience</th>
              <th className="p-1.5 font-black text-white">Version &amp; Review</th>
              <th className="p-1.5 font-black text-white">Proposed checkpoint references</th>
              <th className="p-1.5 font-black text-white">Actions (Word / PDF / Register)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-purple-200 bg-card">
            {filtered98Docs.map((doc) => (
              <tr key={doc.code} className="hover:bg-purple-50/50">
                <td className="p-1.5 font-mono font-black text-foreground whitespace-nowrap">
                  {doc.code}
                </td>
                <td className="p-1.5 font-mono font-bold text-blue-700 whitespace-nowrap">
                  {doc.docNumber}
                </td>
                <td className="p-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="font-black text-foreground">{doc.title}</span>
                    {doc.confidential && (
                      <span className="rounded bg-rose-100 px-1.5 py-0.5 text-xs font-black text-rose-800">
                        Confidential
                      </span>
                    )}
                  </div>
                </td>
                <td className="p-1.5 text-muted-foreground font-semibold">
                  {doc.docType} · {doc.audience}
                </td>
                <td className="p-1.5 whitespace-nowrap">
                  <span className="font-black text-foreground">{doc.version}</span> · Review {doc.reviewDate || 'not set'}
                </td>
                <td className="p-1.5 font-mono text-xs font-bold text-purple-700">
                  {doc.linkedCheckpoints.join(', ')}
                </td>
                <td className="p-1.5 whitespace-nowrap">
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setPreviewDoc(doc)}
                      className="h-8 border-blue-600 px-2 text-xs font-black text-blue-800"
                    >
                      <Eye className="mr-1 h-2.5 w-2.5" /> Inspect
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => handleDownloadWordDoc(doc)}
                      className="h-8 bg-[#0072FF] px-2 text-xs font-black text-white hover:bg-blue-700"
                    >
                      Word (.doc)
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => handleFileDocToPolicyRegister(doc)}
                      className="h-8 bg-[#A100FF] px-2 text-xs font-black text-white hover:bg-purple-700"
                    >
                      Save draft
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}