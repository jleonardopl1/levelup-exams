import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useProfile } from '@/hooks/useProfile';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

/**
 * O LevelUp Exams é só para maiores de 18 anos (D19). Quem entrou pelo Google ou tem conta
 * de antes da regra confirma a idade uma vez; o horário é gravado no servidor (confirm_adult).
 * Sem a coluna no banco (adult_confirmed_at ausente), não bloqueia ninguém.
 */
export function AdultConfirmGate({ children }: { children: JSX.Element }) {
  const { user, signOut } = useAuth();
  const { data: profile } = useProfile();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);

  if (!profile || profile.adult_confirmed_at !== null) return children;

  const confirm = async () => {
    setSaving(true);
    // RPC nova (20261204150000): fora de types.ts até o Lovable regenerar os tipos.
    const { error } = await (supabase.rpc as unknown as (fn: string) => Promise<{ error: unknown }>)('confirm_adult');
    setSaving(false);
    if (error) {
      toast.error('Não foi possível confirmar agora. Tente de novo em instantes.');
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ['profile', user?.id] });
  };

  const decline = async () => {
    toast('O LevelUp Exams é para maiores de 18 anos. Sua sessão foi encerrada.');
    await signOut();
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <Card className="max-w-sm w-full">
        <CardContent className="p-6 space-y-4 text-center">
          <ShieldCheck className="w-10 h-10 text-primary mx-auto" aria-hidden="true" />
          <h1 className="text-lg font-semibold">Confirme sua idade</h1>
          <p className="text-sm text-muted-foreground">
            O LevelUp Exams prepara para concursos públicos e é para maiores de 18 anos.
          </p>
          <Button variant="hero" size="lg" className="w-full" onClick={confirm} disabled={saving}>
            {saving ? 'Salvando...' : 'Tenho 18 anos ou mais'}
          </Button>
          <Button variant="ghost" className="w-full" onClick={decline} disabled={saving}>
            Não tenho 18 anos
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
