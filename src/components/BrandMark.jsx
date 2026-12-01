import React from 'react';

// شعار الموقع: مربع كحلي متدرّج وعليه علامة صح فيروزية وشق الصندوق.
export default function BrandMark({ className = '' }) {
  return (
    <svg viewBox="0 0 64 64" role="img" aria-label="Groups vote" className={className}>
      <defs>
        <linearGradient id="gvMarkBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#24548f" />
          <stop offset="55%" stopColor="#15355c" />
          <stop offset="100%" stopColor="#0a1c33" />
        </linearGradient>
        <linearGradient id="gvMarkCheck" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#8bf3e7" />
          <stop offset="100%" stopColor="#1e9c96" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="url(#gvMarkBg)" />
      <circle cx="48" cy="16" r="13" fill="#2ec4b6" opacity="0.18" />
      <circle cx="14" cy="52" r="10" fill="#4a90d9" opacity="0.16" />
      <path
        d="M17 33.5 27.2 43.6 47.4 20.8"
        fill="none"
        stroke="url(#gvMarkCheck)"
        strokeWidth="7.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="17.5" y="48" width="29" height="5.5" rx="2.75" fill="#ffffff" opacity="0.92" />
    </svg>
  );
}