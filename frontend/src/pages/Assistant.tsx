import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Send, Bot } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { PageHeader, Section } from '../components/common';
import { AssistantChart } from '../components/charts/Charts';
import { Button } from '../components/ui/button';
import { Textarea } from '../components/ui/input';
import { Badge } from '../components/ui/badge';
import { Alert } from '../components/ui/alert';
import { Table, THead, Th, Td, Tr } from '../components/ui/table';
import { titleCase } from '../lib/format';

const SUGGESTIONS = [
  'Why did revenue change this month?',
  'Which products are losing money?',
  'Which customers are most likely to churn?',
  'What should I restock first?',
  'How healthy is my business right now?',
  'Where are returns hurting us most?',
];

interface Turn { question: string; response?: any; error?: string; code?: string }

function Evidence({ evidence }: { evidence: any }) {
  if (!evidence || typeof evidence !== 'object') return null;
  const rows = Object.entries(evidence).filter(([, v]) => v === null || ['string', 'number', 'boolean'].includes(typeof v));
  const nested = Object.entries(evidence).filter(([, v]) => v && typeof v === 'object');
  if (!rows.length && !nested.length) return null;
  return (
    <div>
      <p className="text-sm font-semibold mb-1.5">Evidence</p>
      {rows.length > 0 && (
        <Table><THead><Th>Metric</Th><Th>Value</Th></THead>
          <tbody>{rows.map(([k, v]) => <Tr key={k}><Td>{titleCase(k)}</Td><Td className="tabular-nums">{String(v)}</Td></Tr>)}</tbody></Table>
      )}
      {nested.map(([k, v]) => (
        <details key={k} className="mt-2 border rounded-md px-3 py-2">
          <summary className="text-sm font-medium cursor-pointer">{titleCase(k)}</summary>
          <pre className="text-[12px] overflow-x-auto mt-2 text-[#3D4742] dark:text-[#C9D1CC]">{JSON.stringify(v, null, 2)}</pre>
        </details>
      ))}
    </div>
  );
}

function Answer({ r }: { r: any }) {
  const blocks: [string, string[] | undefined, string][] = [
    ['Facts', r.facts, 'border-[#0F766E]'],
    ['Predictions', r.predictions, 'border-[#334155]'],
    ['Recommendations', r.recommendations, 'border-[#B45309]'],
  ];
  return (
    <div className="space-y-3">
      {r.answer && <p className="text-sm leading-6">{r.answer}</p>}
      <div className="flex flex-wrap gap-1.5">
        {(r.agentsUsed || []).map((a: string) => <Badge key={a} tone="teal"><Bot size={11} /> {titleCase(a)}</Badge>)}
        {r.period && <Badge>{typeof r.period === 'string' ? r.period : `${r.period.from || ''} → ${r.period.to || ''}`}</Badge>}
      </div>
      {blocks.map(([label, items, border]) => items?.length ? (
        <div key={label} className={`border-l-2 ${border} pl-3`}>
          <p className="text-sm font-semibold">{label}</p>
          <ul className="list-disc pl-5 text-sm space-y-1 mt-1">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
        </div>
      ) : null)}
      {(r.charts || []).map((chart: any, i: number) => <AssistantChart key={i} chart={chart} />)}
      <Evidence evidence={r.evidence} />
      {r.assumptions?.length > 0 && (
        <div><p className="text-sm font-semibold">Assumptions</p>
          <ul className="list-disc pl-5 text-[13px] text-[#66706A] space-y-0.5 mt-1">{r.assumptions.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></div>
      )}
    </div>
  );
}

export default function Assistant() {
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const ask = useMutation({
    mutationFn: (q: string) => api<any>('/assistant/query', { method: 'POST', body: { question: q } }),
    onSuccess: (response, q) => setTurns((t) => [...t, { question: q, response }]),
    onError: (e, q) => setTurns((t) => [...t, {
      question: q,
      error: e instanceof Error ? e.message : 'The assistant could not answer.',
      code: e instanceof ApiError ? e.code : undefined,
    }]),
  });
  const submit = (q: string) => { const text = q.trim(); if (!text || ask.isPending) return; setQuestion(''); ask.mutate(text); };

  return (
    <div>
      <PageHeader title="BizAgent Assistant"
        sub="Seven specialist agents answer from your stored records. Facts, predictions and recommendations are kept separate, with the evidence shown — numbers are never invented." />
      <Section className="mb-4">
        <div className="flex flex-wrap gap-1.5 mb-3">
          {SUGGESTIONS.map((s) => (
            <button key={s} onClick={() => submit(s)} disabled={ask.isPending}
              className="rounded-full border px-3 py-1.5 text-[13px] hover:border-[#0F766E] hover:text-[#115E59] disabled:opacity-50">{s}</button>
          ))}
        </div>
        <div className="flex gap-2 items-end">
          <Textarea rows={2} value={question} placeholder="Ask about sales, products, customers, finances or what to do next…"
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(question); } }} />
          <Button onClick={() => submit(question)} disabled={ask.isPending || !question.trim()}>
            <Send size={15} /> {ask.isPending ? 'Agents working…' : 'Ask'}
          </Button>
        </div>
        {ask.isPending && <p className="text-[13px] text-[#66706A] mt-2">The orchestrator is routing your question to the specialist agents…</p>}
      </Section>
      <div className="space-y-4">
        {[...turns].reverse().map((turn, i) => (
          <Section key={turns.length - i} title={turn.question}>
            {turn.error ? (
              <Alert tone="error" title={turn.code === 'AI_SERVICE_UNAVAILABLE' ? 'AI service unavailable' : 'Could not answer'}>
                {turn.code === 'AI_SERVICE_UNAVAILABLE'
                  ? 'The agent service is not reachable right now, so no answer was generated — BizAgent will not fabricate one. Check that the AI service is running, then ask again.'
                  : turn.error}
              </Alert>
            ) : <Answer r={turn.response} />}
          </Section>
        ))}
        {turns.length === 0 && !ask.isPending && (
          <p className="text-sm text-[#66706A]">Pick a suggested question or write your own. Each answer shows which agents ran — full run history is under Agent Operations.</p>
        )}
      </div>
    </div>
  );
}
