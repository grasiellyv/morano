function TabLoader({ label }: { label: string }) {
  return (
    <div className="tabload">
      <div className="tl-bar">
        <i />
      </div>
      <div className="sk" style={{ height: 10, width: 84, marginBottom: 9 }} />
      <div className="sk" style={{ height: 26, width: 190, marginBottom: 20, borderRadius: 8 }} />
      <div className="row g8" style={{ marginBottom: 14 }}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="sk" style={{ height: 58, flex: 1, borderRadius: 14, animationDelay: `${i * 0.12}s` }} />
        ))}
      </div>
      {[0, 1, 2].map((i) => (
        <div key={i} className="sk" style={{ height: 62, borderRadius: 16, marginBottom: 9, animationDelay: `${i * 0.1}s` }} />
      ))}
      <p className="tiny" style={{ marginTop: 14 }}>abrindo {label}…</p>
    </div>
  );
}

export { TabLoader };
