import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, ShieldCheck } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import AdminLoginForm from '@/components/admin/AdminLoginForm';
import { setAdminToken } from '@/lib/api';

export default function AdminLoginButton() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-[11px] font-bold text-muted-foreground shadow-sm transition hover:border-primary/40 hover:text-primary"
        >
          <Lock className="h-3.5 w-3.5" />
          Login
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm" dir="rtl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <ShieldCheck className="h-5 w-5 text-accent" />
            تسجيل دخول المسؤول
          </DialogTitle>
          <DialogDescription>الدخول مخصص لإدارة Groups vote فقط.</DialogDescription>
        </DialogHeader>
        <AdminLoginForm
          onSuccess={(data) => {
            setAdminToken(data.token);
            setOpen(false);
            navigate('/admin');
          }}
        />
      </DialogContent>
    </Dialog>
  );
}