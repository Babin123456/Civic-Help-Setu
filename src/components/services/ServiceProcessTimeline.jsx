import { useMemo } from 'react';
import './ServiceProcessTimeline.css';
import { CheckCircle2, CircleDashed, Clock3, Info } from 'lucide-react';
import { buildServiceProcessTimeline, getTimelineProgress } from '../../services/serviceProcessTimeline';

const TimelineStage = ({ stage, index }) => {
  const complete = stage.status === 'documented';
  return (
    <li className="service-timeline__item" style={{ display: 'grid', gridTemplateColumns: '2.5rem minmax(0, 1fr)', gap: '0.85rem', position: 'relative', paddingBottom: '1.25rem' }}>
      <span className={`service-timeline__marker ${complete ? 'is-complete' : ''}`} aria-hidden="true" style={{ display: 'grid', placeItems: 'center', width: '2.25rem', height: '2.25rem', borderRadius: '50%', background: complete ? 'var(--accent-light)' : 'var(--bg-surface)', border: '1px solid var(--border-main)' }}>
        {complete ? <CheckCircle2 size={17} /> : <CircleDashed size={17} />}
      </span>
      <div className="service-timeline__content" style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
          <h4 style={{ margin: 0, fontSize: '0.98rem', lineHeight: 1.4, overflowWrap: 'anywhere' }}>{index + 1}. {stage.label}</h4>
          <span style={{ fontSize: '0.72rem', borderRadius: '99px', padding: '0.15rem 0.5rem', background: 'var(--glass-bg)', color: 'var(--text-secondary)' }}>
            {complete ? 'Recorded in guide' : 'Not recorded'}
          </span>
        </div>
        <p style={{ margin: '0.35rem 0 0.5rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{stage.description}</p>
        {stage.items.length > 0 && (
          <ul style={{ margin: 0, paddingLeft: '1.15rem' }}>
            {stage.items.map((item) => (
              <li key={item.id} style={{ marginBottom: '0.45rem' }}>
                <strong>{item.title}</strong>
                {item.description ? <p style={{ margin: '0.15rem 0', color: 'var(--text-secondary)', fontSize: '0.82rem' }}>{item.description}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
};

export default function ServiceProcessTimeline({ service }) {
  const timeline = useMemo(() => buildServiceProcessTimeline(service), [service]);
  const progress = getTimelineProgress(timeline);
  if (!service) return null;

  return (
    <section aria-labelledby="service-process-timeline-title" style={{ margin: '1rem 0', padding: '1rem', border: '1px solid var(--border-main)', borderRadius: '0.75rem', background: 'var(--bg-surface)' }}>
      <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', marginBottom: '0.5rem' }}>
        <Clock3 size={19} aria-hidden="true" />
        <h3 id="service-process-timeline-title" style={{ margin: 0, fontSize: '1.05rem' }}>Service process, step by step</h3>
      </div>
      <p style={{ margin: '0 0 0.75rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
        {progress.documented} of {progress.total} stages contain steps recorded in this guide. This is a reading aid, not a live application tracker.
      </p>
      <div role="progressbar" aria-label="Documented process stages" aria-valuemin="0" aria-valuemax={progress.total} aria-valuenow={progress.documented}
        style={{ height: '0.45rem', borderRadius: '99px', background: 'var(--border-main)', overflow: 'hidden', marginBottom: '1rem' }}>
        <div style={{ height: '100%', width: `${progress.percent}%`, background: 'var(--accent-main)' }} />
      </div>
      {timeline.stages.length ? (
        <ol style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {timeline.stages.map((stage, index) => <TimelineStage key={stage.id} stage={stage} index={index} />)}
        </ol>
      ) : <p role="status">No process steps have been recorded for this service.</p>}
      {timeline.notices.length > 0 && (
        <div role="note" style={{ display: 'flex', gap: '0.4rem', alignItems: 'flex-start', padding: '0.65rem', background: 'var(--glass-bg)', borderRadius: '0.5rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
          <Info size={15} aria-hidden="true" /> {timeline.notices.join(' ')}
        </div>
      )}
    </section>
  );
}
