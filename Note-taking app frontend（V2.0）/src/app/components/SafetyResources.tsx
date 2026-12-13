import { useState } from 'react';
import { ChevronDown, HeartHandshake, Phone } from 'lucide-react';

const RESOURCES = [
  { label: '全国 24 小时心理援助热线', value: '400-161-9995（按 1）' },
  { label: '北京心理危机研究与干预中心', value: '010-82951332' },
  { label: '紧急情况', value: '120 / 110' },
];

export function SafetyResources({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div
      className="rounded-3xl"
      style={{ background: 'var(--hi-card-bg)', border: '1px solid var(--hi-card-border)', boxShadow: 'var(--hi-card-shadow)' }}
    >
      <button className="w-full p-4 flex items-center gap-3 text-left" onClick={() => setOpen((v) => !v)}>
        <div className="w-9 h-9 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(236,72,153,0.10)' }}>
          <HeartHandshake size={17} style={{ color: '#EC4899' }} />
        </div>
        <div className="flex-1">
          <p style={{ color: 'var(--hi-text-primary)', fontSize: '13px', fontWeight: 900 }}>如果你正处在很难的时刻</p>
          <p style={{ color: 'var(--hi-text-secondary)', fontSize: '11px', marginTop: 2 }}>
            拾思会陪着你，但它不能替代真实的人和专业帮助
          </p>
        </div>
        <ChevronDown size={16} style={{ color: 'var(--hi-text-tertiary)', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
      </button>

      {open && (
        <div className="px-4 pb-4">
          <p style={{ color: 'var(--hi-text-secondary)', fontSize: '11.5px', lineHeight: 1.7 }}>
            拾思不做心理诊断，也不是危机干预工具。如果你感到强烈痛苦、绝望，或出现伤害自己的念头，请优先联系一个真实的人：信任的朋友、家人，或下面的专业机构。你不必解释得很清楚，能开口就已经很不容易。
          </p>
          <div className="mt-3 space-y-2">
            {RESOURCES.map((item) => (
              <div key={item.label} className="flex items-center gap-2 px-3 py-2 rounded-2xl" style={{ background: 'var(--hi-chip-bg)' }}>
                <Phone size={12} style={{ color: '#EC4899', flexShrink: 0 }} />
                <p style={{ color: 'var(--hi-text-secondary)', fontSize: '11px' }}>{item.label}</p>
                <p style={{ color: 'var(--hi-text-primary)', fontSize: '11.5px', fontWeight: 800, marginLeft: 'auto' }}>{item.value}</p>
              </div>
            ))}
          </div>
          <p style={{ color: 'var(--hi-text-tertiary)', fontSize: '10.5px', marginTop: 10, lineHeight: 1.6 }}>
            思想画像和 AI 对话只用于陪伴与梳理，不会用于诊断。你可以随时删除任何一条理解。
          </p>
        </div>
      )}
    </div>
  );
}
