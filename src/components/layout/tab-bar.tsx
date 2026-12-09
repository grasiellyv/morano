"use client";

type TabBarItem = { id: string; label: string; icon?: React.ReactNode };

export function TabBar({
  active,
  items,
  onNavigate,
}: {
  active: string;
  items: readonly TabBarItem[];
  onNavigate?: (id: string) => void;
}) {
  return (
    <div className="tabbar">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className="tab-item"
          data-on={active === item.id ? "1" : "0"}
          aria-current={active === item.id ? "page" : undefined}
          onClick={() => onNavigate?.(item.id)}
        >
          {item.icon && <span className="tab-ico">{item.icon}</span>}
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );
}
