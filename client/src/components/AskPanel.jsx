import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUp, Eraser, Sparkles } from 'lucide-react';
import { api } from '../api.js';
import { colorOf, iconOf } from '../colors.js';

export default function AskPanel({ nodesById, onHighlight, onSelect }) {
  const { t } = useTranslation();
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const endRef = useRef();

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [history, loading]);

  const ask = async (q = question) => {
    if (!q.trim() || loading) return;
    setLoading(true);
    setQuestion('');
    setHistory((h) => [...h, { q }]);
    try {
      const res = await api.ask(q);
      setHistory((h) => [...h.slice(0, -1), { q, ...res }]);
      onHighlight(res.nodeIds);
    } catch (err) {
      setHistory((h) => [...h.slice(0, -1), { q, error: err.message }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ask">
      <div className="chat">
        {!history.length && (
          <div className="ask-intro">
            <div className="ai-orb"><Sparkles size={22} /></div>
            <p className="muted">{t('ask.examples')}</p>
            {['ex1', 'ex2', 'ex3'].map((k) => (
              <button key={k} className="suggestion" onClick={() => ask(t(`ask.${k}`))}>{t(`ask.${k}`)}</button>
            ))}
          </div>
        )}

        {history.map((h, i) => (
          <div key={i} className="turn">
            <div className="bubble user">{h.q}</div>
            {h.answer === undefined && !h.error ? (
              <div className="bubble ai typing"><span /><span /><span /></div>
            ) : h.error ? (
              <div className="bubble ai error">{h.error}</div>
            ) : (
              <div className="bubble ai">
                <div className="answer">{h.answer}</div>
                {h.semantic && <span className="semantic-badge"><Sparkles size={11} /> {t('ask.semantic')}</span>}
                {h.nodeIds.length > 0 && (
                  <div className="related">
                    <div className="related-label">{t('ask.related')}</div>
                    <div className="related-chips">
                      {h.nodeIds.map((id) => nodesById.get(id)).filter(Boolean).map((n) => {
                        const Icon = iconOf(n.type);
                        return (
                          <button key={n.id} className="entity-chip" style={{ '--c': colorOf(n.type) }}
                            onClick={() => { onHighlight(h.nodeIds); onSelect(n.id); }}>
                            <Icon size={12} /> {n.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <form className="composer" onSubmit={(e) => { e.preventDefault(); ask(); }}>
        {history.length > 0 && (
          <button type="button" className="icon-btn sm" title={t('ask.clear')}
            onClick={() => { setHistory([]); onHighlight([]); }}>
            <Eraser size={15} />
          </button>
        )}
        <textarea
          rows={1}
          placeholder={t('ask.placeholder')}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              ask();
            }
          }}
        />
        <button className="send" disabled={loading || !question.trim()} aria-label={t('ask.send')}>
          <ArrowUp size={17} />
        </button>
      </form>
    </div>
  );
}
