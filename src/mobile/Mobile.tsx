// Databases on Deck's phone app (the `Mobile` export), drawn with Deck's phone kit: the connections the PC keeps, a
// connection's tables and views, a table's first rows, and a query of your own, each result's rows as cards with a
// screen per row for every field. The connection is opened on the PC (the db_* commands, or its helper) while its
// screen is open, and closed when it is left. Writes go through only where the connection allows them, as on the PC.
// Adding or editing a connection is the PC's.
import { useEffect, useState } from "react";
import { Database, Eye, Loader2, Play, Table2 } from "lucide-react";
import { configRead } from "../../shim/bridge.js";
import { Button, Group, Row, Stack, toast, useNav } from "../../shim/mobile.js";
import { cell, isFile, previewFor, type Connection, type Result, type SchemaTable, type Source } from "../db";
import { open } from "../sources";

const errOf = (e: unknown) => String((e as Error)?.message ?? e);
const mono = { fontFamily: '"Cascadia Mono", ui-monospace, Consolas, monospace' };
const ENGINE: Record<string, string> = { sqlite: "SQLite", postgres: "Postgres", mysql: "MySQL", mssql: "SQL Server", redis: "Redis", mongo: "MongoDB" };
const SHOWN = 200;
/** Where a connection points, without its password. */
const where = (c: Connection) => (isFile(c.engine) ? c.target.split(/[\\/]/).pop() ?? c.target : c.target.replace(/\/\/([^:@/]+):[^@/]*@/, "//$1@")) + (c.sshHost ? ` via ${c.sshHost}` : "");
const text = (v: unknown) => { const c = cell(v); return c.kind === "null" ? "NULL" : c.text; };

function RowScreen({ columns, row }: { columns: string[]; row: unknown[] }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-8">
      <Group>
        {columns.map((c, i) => (
          <div key={c + i} className="border-b border-subtle px-4 py-3 last:border-b-0">
            <div className="text-[13px] text-text-muted">{c}</div>
            <div className={"mt-0.5 whitespace-pre-wrap break-words text-[14.5px] " + (row[i] === null ? "text-text-muted" : "text-text-primary")} style={{ ...mono, userSelect: "text" }}>{text(row[i])}</div>
          </div>
        ))}
      </Group>
    </div>
  );
}

/** A result's rows as cards: the first fields of each, and a screen with all of them. */
function Rows({ r }: { r: Result }) {
  const nav = useNav();
  if (!r.columns.length) return <p className="mx-5 mt-4 text-[14px] text-text-muted">Done{r.total != null ? `: ${r.total} row${r.total === 1 ? "" : "s"}` : ""}.</p>;
  const rows = r.rows.slice(0, SHOWN);
  return (
    <Group title={`${r.rows.length}${r.truncated ? "+" : ""} row${r.rows.length === 1 ? "" : "s"}${r.rows.length > SHOWN ? `, the first ${SHOWN} shown` : ""}`}>
      {!rows.length && <p className="px-4 py-3 text-[14px] text-text-muted">No rows.</p>}
      {rows.map((row, i) => (
        <button key={i} onClick={() => nav.push(<RowScreen columns={r.columns} row={row} />, `Row ${i + 1}`)}
          className="block w-full border-b border-subtle px-4 py-3 text-left last:border-b-0 active:bg-white/5">
          {r.columns.slice(0, 4).map((c, j) => (
            <div key={c + j} className="flex min-w-0 gap-2 text-[13.5px] leading-6">
              <span className="w-24 shrink-0 truncate text-text-muted">{c}</span>
              <span className={"min-w-0 flex-1 truncate " + (row[j] === null ? "text-text-muted" : "text-text-primary")} style={mono}>{text(row[j])}</span>
            </div>
          ))}
          {r.columns.length > 4 && <div className="text-[12.5px] text-text-muted">+{r.columns.length - 4} more</div>}
        </button>
      ))}
    </Group>
  );
}

/** Runs one statement and shows what came back. */
function useRun(src: Source, conn: Connection) {
  const [r, setR] = useState<Result | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (sql: string) => {
    setBusy(true); setErr("");
    try { setR(await src.run(sql, conn.allowWrites)); } catch (e) { setErr(errOf(e)); setR(null); } finally { setBusy(false); }
  };
  return { r, err, busy, run };
}

function TableScreen({ src, conn, t }: { src: Source; conn: Connection; t: SchemaTable }) {
  const { r, err, busy, run } = useRun(src, conn);
  useEffect(() => { void run(previewFor(conn.engine, t.name)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-8">
      {t.columns.length > 0 && <Group title="Columns">
        <div className="flex flex-wrap gap-1.5 p-3">{t.columns.map((c) => (
          <span key={c.name} className="rounded-full bg-card px-2.5 py-1 text-[12.5px] text-text-secondary" style={mono}>{c.pk ? "🔑 " : ""}{c.name} <span className="text-text-muted">{c.type}</span></span>
        ))}</div>
      </Group>}
      {busy && <p className="mx-5 mt-4 flex items-center gap-2 text-[14px] text-text-muted"><Loader2 size={16} className="animate-spin" />Reading the rows…</p>}
      {err && <p className="mx-5 mt-4 text-[14px] text-[rgb(var(--tone-red-400))]">{err}</p>}
      {r && <Rows r={r} />}
    </div>
  );
}

function QueryScreen({ src, conn }: { src: Source; conn: Connection }) {
  const { r, err, busy, run } = useRun(src, conn);
  const [sql, setSql] = useState("");
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-8">
      <div className="mx-4 mt-3">
        <textarea value={sql} onChange={(e) => setSql(e.target.value)} rows={5} placeholder={conn.engine === "redis" ? "GET key" : conn.engine === "mongo" ? '{ "find": "collection" }' : "select * from …"}
          autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-label="Query"
          className="w-full resize-y rounded-[12px] border border-subtle bg-panel p-3 text-[14px] text-text-primary outline-none focus:border-[var(--accent)]" style={mono} />
        <Button kind="primary" icon={busy ? <Loader2 size={17} className="animate-spin" /> : <Play size={17} />} disabled={busy || !sql.trim()} onClick={() => void run(sql)} className="mt-2 w-full">Run</Button>
        <p className="mt-2 text-[13px] text-text-muted">{conn.allowWrites ? "This connection allows writes." : "Read only: the database refuses a write."}</p>
      </div>
      {err && <p className="mx-5 mt-4 whitespace-pre-wrap break-words text-[14px] text-[rgb(var(--tone-red-400))]">{err}</p>}
      {r && <Rows r={r} />}
    </div>
  );
}

function ConnScreen({ conn }: { conn: Connection }) {
  const nav = useNav();
  const [src, setSrc] = useState<Source | null>(null);
  const [tables, setTables] = useState<SchemaTable[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let s: Source | null = null, gone = false;
    open(conn).then(async (opened) => {
      s = opened;
      if (gone) { void opened.close(); return; }
      setSrc(opened);
      setTables((await opened.schema()).tables);
    }).catch((e) => { setErr(errOf(e)); setTables([]); });
    // The connection is the PC's to hold only while this screen is open.
    return () => { gone = true; void s?.close().catch((e) => console.warn("[db] closing the connection failed", e)); };
  }, [conn.id]);
  const list = (kind: string) => (tables ?? []).filter((t) => (kind === "view" ? t.kind === "view" : t.kind !== "view"));
  const rows = (ts: SchemaTable[], icon: React.ReactNode) => ts.map((t) => (
    <Row key={t.name} icon={icon} label={<span className="block truncate" style={mono}>{t.name}</span>} note={t.columns.length ? `${t.columns.length} columns` : undefined}
      onClick={() => src && nav.push(<TableScreen src={src} conn={conn} t={t} />, t.name)} />
  ));
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-8">
      {tables === null && <p className="mx-5 mt-4 flex items-center gap-2 text-[14px] text-text-muted"><Loader2 size={16} className="animate-spin" />Connecting on the PC…</p>}
      {err && <p className="mx-5 mt-4 whitespace-pre-wrap break-words text-[14px] text-[rgb(var(--tone-red-400))]">{err}</p>}
      {src && <div className="mx-4 mt-3"><Button kind="primary" icon={<Play size={17} />} onClick={() => nav.push(<QueryScreen src={src} conn={conn} />, "Query")} className="w-full">Run a query</Button></div>}
      {list("table").length > 0 && <Group title="Tables">{rows(list("table"), <Table2 size={19} />)}</Group>}
      {list("view").length > 0 && <Group title="Views">{rows(list("view"), <Eye size={19} />)}</Group>}
      {tables && !tables.length && !err && <p className="mx-5 mt-4 text-[14px] text-text-muted">No tables.</p>}
    </div>
  );
}

function Home() {
  const nav = useNav();
  const [conns, setConns] = useState<Connection[] | null>(null);
  useEffect(() => {
    configRead("plugin-db").then((t) => setConns(t.trim() ? (JSON.parse(t).connections ?? []) : []))
      .catch((e) => { console.warn("[db] connections load failed", e); toast("Could not read the connections", "error"); setConns([]); });
  }, []);
  if (!conns) return <p className="mx-5 mt-6 text-[14px] text-text-muted">Reading the connections…</p>;
  if (!conns.length) return <div className="mx-5 mt-6 flex items-start gap-3 text-[14px] leading-snug text-text-muted"><Database size={19} className="mt-0.5 shrink-0" />No connections yet. Add one in Databases on the PC.</div>;
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-8">
      <Group title="Connections">
        {conns.map((c) => <Row key={c.id} icon={<Database size={19} />} label={c.name || where(c)} note={`${ENGINE[c.engine] ?? c.engine} · ${where(c)}${c.allowWrites ? " · writes on" : ""}`}
          onClick={() => nav.push(<ConnScreen conn={c} />, c.name || ENGINE[c.engine])} />)}
      </Group>
    </div>
  );
}

export function Mobile() {
  return <div className="flex h-full min-h-0 flex-col bg-app text-text-primary"><Stack root={<Home />} /></div>;
}
