import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { BarChart3, Home as HomeIcon, Radio, Vote, UserRound } from 'lucide-react';
import AdminLoginButton from '@/components/AdminLoginButton';
import BrandMark from '@/components/BrandMark';
import ParticipantAvatar from '@/components/ParticipantAvatar';
import ThemeToggle from '@/components/ThemeToggle';
import { useParticipant } from '@/lib/participantStore';
import useLiveAvailable from '@/hooks/useLiveAvailable';
import { cn } from '@/lib/utils';

const LINKS = [
  { to: '/', label: 'الرئيسية', icon: HomeIcon, end: true },
  { to: '/live', label: 'اللايف', icon: Radio },
  { to: '/vote', label: 'التصويت', icon: Vote },
  { to: '/results', label: 'النتائج', icon: BarChart3 },
  { to: '/profile', label: 'ملفي', icon: UserRound },
];

export default function SiteHeader() {
  const { participant } = useParticipant();
  const liveAvailable = useLiveAvailable();
  const links = liveAvailable ? LINKS : LINKS.filter((link) => link.to !== '/live');

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-md">
      <div className="border-b border-border/50 bg-secondary/40 px-4 py-1 text-center text-[10px] font-semibold tracking-wide text-muted-foreground">
        Designed by HamouComputer
      </div>
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
        <Link to="/" className="flex items-center gap-2.5">
          <BrandMark className="h-10 w-10 rounded-2xl shadow-card" />
          <span className="leading-tight">
            <span className="block font-heading text-base font-extrabold text-primary">
              Groups vote
            </span>
            <span className="block text-[10px] text-muted-foreground">
              تصويتات أقسام الامتياز
            </span>
          </span>
        </Link>

        <nav className="ms-auto hidden items-center gap-1 sm:flex">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                cn(
                  'rounded-full px-3 py-1.5 text-sm font-semibold transition',
                  isActive
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-secondary hover:text-primary'
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="ms-auto flex items-center gap-2 sm:ms-2">
          {participant ? (
            <Link
              to="/profile"
              className="flex items-center gap-2 rounded-full border border-border bg-card px-1.5 py-1 text-xs font-semibold text-primary shadow-sm transition hover:border-accent/50"
            >
              <ParticipantAvatar
                size="xs"
                name={participant.full_name}
                gender={participant.gender}
                photoUrl={participant.photo_url}
              />
              <span className="max-w-[7rem] truncate">{participant.full_name}</span>
            </Link>
          ) : null}
          <ThemeToggle />
          <AdminLoginButton />
        </div>
      </div>

      <nav className="flex items-center gap-1 overflow-x-auto border-t border-border/60 px-3 py-1.5 sm:hidden">
        {links.map((link) => {
          const Icon = link.icon;
          return (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition',
                  isActive
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-secondary'
                )
              }
            >
              <Icon className="h-3.5 w-3.5" />
              {link.label}
            </NavLink>
          );
        })}
      </nav>
    </header>
  );
}