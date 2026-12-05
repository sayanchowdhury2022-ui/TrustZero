import { exportReport } from "../engine/index.ts";
import type { AnalysisReport } from "../engine/index.ts";
import { Icon } from "./Icons.tsx";

export function Results({ report, at, onPaymentHelp }: {report:AnalysisReport; at:Date; onPaymentHelp:()=>void}) {
  function save(format:"text"|"json") {
    const file=exportReport(report,format,at);
    const objectUrl=URL.createObjectURL(new Blob([file.content],{type:file.mime}));
    try {
      const link=document.createElement("a"); link.href=objectUrl;
      link.download=file.filename; link.click();
    } finally { setTimeout(()=>URL.revokeObjectURL(objectUrl),1000); }
  }
  const {coverage,findings}=report;
  const tone=report.score===null?"neutral":report.score>=60?"high":report.score>=20?"caution":"low";
  return <section className={"results panel "+tone} aria-labelledby="result-title">
    <div className="panel-kicker"><Icon name="file" size={16}/> Analysis report</div>
    <h3 id="result-title">{report.classification}</h3>
    <p className="index-line"><strong>{report.score??"—"}</strong> {report.score!==null&&"/ 100 · "}Heuristic risk index</p>
    {report.score!==null && <meter aria-label="Heuristic risk index" min={0} max={100} value={report.score}/>}
    <p>{report.score===null?"There is too little usable information for an index.":findings.length?"Review the observed signals before deciding what to do.":"Few known signals appeared. Verify the sender through a channel you trust."}</p>
    <h4>Evidence <span className="count">{findings.length}</span></h4>
    {findings.map(f=><details key={f.id} className="finding"><summary><span>{f.title}</span><small>{f.severity}</small><Icon name="drop" size={14}/></summary><div><p>{f.observation}</p>{f.normalizedExcerpt&&<blockquote>{f.normalizedExcerpt}</blockquote>}<p>{f.explanation}</p><p><b>Next step</b> {f.action}</p><small>{f.id} · {f.source}</small></div></details>)}
    <details className="finding"><summary>Coverage and limitations<Icon name="drop" size={14}/></summary><div><p>{coverage.urlsAttempted} URL candidates inspected · {coverage.headerFieldsRead} recognised header fields.</p>
      {report.urls.map((u,i)=><p key={i}>Defanged host <code>{u.hostname??"Unavailable"}</code></p>)}
      {report.authentication.map(a=><p key={a.protocol+a.status}>Pasted {a.protocol.toUpperCase()} outcome · {a.status}</p>)}
      {report.limitations.map(line=><p key={line}>{line}</p>)}</div></details>
    <div className="report-recovery"><button className="quiet-button" type="button" onClick={onPaymentHelp}><Icon name="life" size={16}/>Money already sent?</button></div>
    <div className="exports"><p>Saved reports may contain sensitive details.</p>
      <button className="quiet-button" onClick={()=>save("text")}><Icon name="download" size={16}/>Save text report</button>
      <button className="quiet-button" onClick={()=>save("json")}>Save JSON report</button></div>
  </section>;
}
