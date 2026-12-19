export default function AnalyticsLoading() {
  return (
    <main className="mm-admin-main">
      <div className="mb-6 h-8 w-64 rounded-lg skeleton-shimmer" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-28 rounded-2xl skeleton-shimmer" />
        ))}
      </div>
      <div className="mm-panel h-64 skeleton-shimmer" />
    </main>
  );
}
