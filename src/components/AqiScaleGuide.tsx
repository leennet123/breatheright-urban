const AQI_SCALE_ITEMS = [
  {
    range: '0–50',
    label: 'Good',
    dotClass: 'bg-emerald-600',
    note: 'Minimal risk for all groups; ideal for outdoor exercise and natural ventilation.',
  },
  {
    range: '51–100',
    label: 'Moderate',
    dotClass: 'bg-amber-600',
    note: 'Acceptable overall; unusually sensitive individuals should pace prolonged exertion.',
  },
  {
    range: '101–150',
    label: 'Sensitive Groups',
    dotClass: 'bg-orange-600',
    note: 'People with asthma, children, and older adults should reduce sustained outdoor effort.',
  },
  {
    range: '151–200',
    label: 'Unhealthy',
    dotClass: 'bg-red-600',
    note: 'Everyone may notice irritation; shift workouts indoors and consider N95 protection.',
  },
  {
    range: '201–300',
    label: 'Very Unhealthy',
    dotClass: 'bg-purple-700',
    note: 'Health alert: avoid outdoor exertion, keep windows sealed, and filter indoor air.',
  },
  {
    range: '301+',
    label: 'Hazardous',
    dotClass: 'bg-rose-900',
    note: 'Emergency conditions: stay indoors with purified air and minimize any outdoor trips.',
  },
];

export function AqiScaleGuide() {
  return (
    <section
      id="reference"
      className="bg-white border border-slate-200 rounded-xl p-6"
      aria-labelledby="reference-heading"
    >
      <div className="mb-4">
        <h2 id="reference-heading" className="text-lg font-semibold text-slate-900">
          US EPA AQI Reference Scale
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          How BreatheRight Urban classifies exposure tiers and frames profile-specific actions.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {AQI_SCALE_ITEMS.map((item) => (
          <div
            key={item.range}
            className="border border-slate-200 rounded-lg p-3.5 bg-slate-50/50 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900">
                <span className={`w-2.5 h-2.5 rounded-full ${item.dotClass}`} aria-hidden="true" />
                {item.label}
              </span>
              <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
                {item.range}
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{item.note}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
