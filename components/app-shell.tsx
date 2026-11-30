"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { logout } from "@/app/actions";
import type { Module, PublicUser } from "@/lib/store";

type MenuItem = { id: Module; title: string; icon: string };

export function AppShell({ user, module, title, menu, children }: {
  user: PublicUser;
  module: Module;
  title: string;
  menu: MenuItem[];
  children: ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);

  function closeMenu() {
    setMenuOpen(false);
    menuButton.current?.focus();
  }

  useEffect(() => {
    if (!menuOpen) return;
    closeButton.current?.focus();
    const desktop = window.matchMedia("(min-width: 1025px)");
    function onResize(event: MediaQueryListEvent) {
      if (event.matches) setMenuOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButton.current?.focus();
      } else if (event.key === "Tab") {
        const elements = sidebar.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
        if (!elements?.length) return;
        const first = elements[0];
        const last = elements[elements.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }
    desktop.addEventListener("change", onResize);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      desktop.removeEventListener("change", onResize);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  return (
    <div className="app-shell">
      {menuOpen && <button className="menu-overlay" type="button" aria-label="Cerrar menú" tabIndex={-1} onClick={closeMenu} />}
      <aside ref={sidebar} id="main-menu" className={`sidebar${menuOpen ? " sidebar-open" : ""}`}>
        <div className="sidebar-header">
          <Link className="brand" href="/" onClick={() => { if (menuOpen) closeMenu(); }}><span className="brand-icon">◈</span><span>VentaBase<small>PANEL DE GESTIÓN</small></span></Link>
          <button ref={closeButton} className="menu-close" type="button" aria-label="Cerrar menú" onClick={closeMenu}>×</button>
        </div>
        <div className="nav-label">MENÚ PRINCIPAL</div>
        <nav className="nav" aria-label="Menú principal">
          {menu.map((item) => (
            <Link className={item.id === module ? "active" : ""} aria-current={item.id === module ? "page" : undefined} href={item.id === "inicio" ? "/" : `/${item.id}`} key={item.id} onClick={() => { if (menuOpen) closeMenu(); }}>
              <span className="nav-icon" aria-hidden="true">{item.icon}</span>{item.title}
            </Link>
          ))}
        </nav>
        <p className="sidebar-note">Panel de demostración<br />Datos temporales en memoria</p>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="topbar-leading">
            <button ref={menuButton} className="menu-toggle" type="button" aria-label="Abrir menú" aria-expanded={menuOpen} aria-controls="main-menu" onClick={() => setMenuOpen(true)}>
              <span aria-hidden="true">☰</span>
            </button>
            <span className="topbar-title">Espacio de trabajo / {title}</span>
          </div>
          <div className="account">
            <span className="avatar">{user.name[0]}</span>
            <div><div className="account-name">{user.name}</div><div className="account-role">{user.role}</div></div>
            <form action={logout}><button className="logout" type="submit">Cerrar sesión</button></form>
          </div>
        </header>
        <main className="main">{children}</main>
      </div>
    </div>
  );
}
