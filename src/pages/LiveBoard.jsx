import React, { useState } from 'react';
import { useCol, PageHeader, Card, Badge, go, Stat } from '../ui';
import { today, waLink } from '../utils';
import { ProblemRow } from './SiteWork';
import { hasAny } from '../roles';
import { Icon } from '../icons';

/* ================= LIVE BOARD =================
   Every site team on one screen, for the installation / service manager:
   who checked in, which site they are on now, today's jobs, problems raised and site diaries still missing. */

const tm = (ms) => new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

export default function LiveBoard({ user }) {
  const td = today();
  const teams = useCol('teams');
  const staff = useCol('staff').filter((s) => s.active !== false);
  const att = useCol('attendance', [['date', '==', td]]);
  const logs = useCol('siteLog', [['date', '==', td]]);
  const jobs = useCol('visits', [['date', '==', td]]);
  const late = useCol('visits', [['status', 'in', ['Scheduled', 'In Progress']], ['date', '<', td]]);
  const issues = useCol('siteIssues', [['status', '==', 'Open']]);
  const diary = useCol('diary', [['date', '==', td]]);
  const sites = useCol('projects', [['status', '==', 'Order']]);
  const [only, setOnly] = useState('');
  const canAct = hasAny(user, 'projects', 'service', 'stores');
  // a site needs today's diary once material is there and it is not handed over
  const working = sites.filter((p) => p.teamId && !p.handoverAt && ['Dispatched', 'Delivered'].includes(p.material?.status));
  const hour = new Date().getHours();

  const board = teams.map((t) => {
    const members = staff.filter((s) => s.teamId === t.id);
    const people = members.map((m) => {
      const a = att.find((x) => x.staffId === m.id);
      const mine = logs.filter((x) => x.staffId === m.id).sort((x, y) => x.at - y.at);
      const last = mine[mine.length - 1];
      const at = last?.type === 'arrive' ? sites.find((p) => p.id === last.projectId) : null;
      const job = jobs.find((v) => v.teamId === t.id && v.status === 'In Progress');
      return { m, in: a?.inTime, out: a?.outTime, leave: a?.status && /leave|absent/i.test(a.status), at, since: at ? last.at : null, job };
    });
    const tJobs = jobs.filter((v) => v.teamId === t.id);
    const tLate = late.filter((v) => v.teamId === t.id);
    const tIssues = issues.filter((x) => x.teamId === t.id);
    const tSites = working.filter((p) => p.teamId === t.id);
    const noDiary = tSites.filter((p) => !diary.some((d) => d.projectId === p.id));
    return { t, people, tJobs, tLate, tIssues, tSites, noDiary, leader: members.find((m) => m.id === t.leaderId) };
  }).filter((b) => b.people.length || b.tJobs.length || b.tSites.length);

  const shown = only ? board.filter((b) => b.t.id === only) : board;
  const sum = (k) => board.reduce((s, b) => s + (typeof k === 'function' ? k(b) : b[k].length), 0);
  return (
    <div className="page">
      <PageHeader title="Live board" sub={`Every site team today — ${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })}. Updates by itself.`} />
      <div className="stats">
        <Stat label="Checked in" value={`${sum((b) => b.people.filter((x) => x.in).length)} / ${sum((b) => b.people.length)}`} tone="green" />
        <Stat label="Jobs done today" value={`${sum((b) => b.tJobs.filter((v) => v.status === 'Done').length)} / ${sum('tJobs')}`} sub={sum('tLate') ? `${sum('tLate')} late from earlier` : ''} tone={sum('tLate') ? 'amber' : ''} />
        <Stat label="Open problems" value={sum('tIssues')} tone={sum('tIssues') ? 'red' : 'green'} />
        <Stat label="Site diaries missing" value={sum('noDiary')} sub={hour < 17 ? 'Filled at the end of the day' : ''} tone={sum('noDiary') && hour >= 17 ? 'red' : ''} />
      </div>
      {board.length > 1 && <div className="chips"><button className={'chip' + (!only ? ' on' : '')} onClick={() => setOnly('')}>All teams</button>{board.map((b) => <button key={b.t.id} className={'chip' + (only === b.t.id ? ' on' : '')} onClick={() => setOnly(b.t.id)}>{b.t.name}{b.tIssues.length ? ` (${b.tIssues.length})` : ''}</button>)}</div>}
      {board.length === 0 && <Card><p className="muted">No site teams yet — make them in Staff & Teams.</p></Card>}
      <div className="lb-grid">
        {shown.map((b) => (
          <Card key={b.t.id} title={<>{b.t.name} {b.tIssues.length > 0 && <Badge tone="red">{b.tIssues.length} problem{b.tIssues.length > 1 ? 's' : ''}</Badge>}</>}
            actions={b.leader?.phone && <a className="btn ghost sm" href={'tel:' + b.leader.phone}>Call {b.leader.name.split(' ')[0]}</a>}>
            <div className="lb-people">
              {b.people.map((x) => (
                <div key={x.m.id} className={'lb-person' + (x.at ? ' on' : x.in ? ' in' : ' off')}>
                  <span className="lb-dot" aria-hidden />
                  <div>
                    <b>{x.m.name}</b>
                    <div className="muted small">
                      {x.leave ? 'On leave' : !x.in ? 'Not checked in' : <>In {x.in}{x.out ? ` · out ${x.out}` : ''}</>}
                      {x.at && <> · <button className="link small" onClick={() => go('orders/' + x.at.id)}>at {x.at.clientName}</button> since {tm(x.since)}</>}
                      {!x.at && x.job && <> · on job: {x.job.title}</>}
                    </div>
                  </div>
                  {x.m.phone && <a className="icon-btn" href={'tel:' + x.m.phone} aria-label={'Call ' + x.m.name}><Icon k="phone" size={15} /></a>}
                </div>
              ))}
            </div>
            {b.tJobs.length > 0 && <>
              <h4 className="section-title">Today's jobs ({b.tJobs.filter((v) => v.status === 'Done').length}/{b.tJobs.length} done)</h4>
              {b.tJobs.sort((x, y) => (x.time || '99').localeCompare(y.time || '99')).map((v) => (
                <div key={v.id} className="row between small lb-job"><span>{v.time ? v.time + ' · ' : ''}{v.title} <span className="muted">· {v.clientName}</span></span><Badge tone={v.status === 'Done' ? 'green' : v.status === 'In Progress' ? 'blue' : 'grey'}>{v.status}</Badge></div>
              ))}
            </>}
            {b.tLate.length > 0 && <p className="small danger-text">{b.tLate.length} job{b.tLate.length > 1 ? 's' : ''} from earlier days not done.</p>}
            {b.tSites.length > 0 && <>
              <h4 className="section-title">Installation sites</h4>
              {b.tSites.map((p) => {
                const has = diary.some((d) => d.projectId === p.id);
                return <div key={p.id} className="row between small lb-job"><button className="link small" onClick={() => go('orders/' + p.id)}>{p.clientName}</button><span>{p.install?.progress || 0}% · {has ? <span className="green-text">diary ✓</span> : <span className={hour >= 17 ? 'danger-text' : 'muted'}>no diary yet</span>}</span></div>;
              })}
              {b.noDiary.length > 0 && hour >= 17 && b.leader?.phone && <a className="btn ghost sm" target="_blank" rel="noreferrer" href={waLink(b.leader.phone, `Please fill today's site diary for: ${b.noDiary.map((p) => p.clientName).join(', ')}. Thank you.`)}>Remind {b.leader.name.split(' ')[0]} on WhatsApp</a>}
            </>}
            {b.tIssues.length > 0 && <>
              <h4 className="section-title">Problems</h4>
              {b.tIssues.map((x) => <ProblemRow key={x.id} x={x} canAct={canAct} />)}
            </>}
          </Card>
        ))}
      </div>
    </div>
  );
}
