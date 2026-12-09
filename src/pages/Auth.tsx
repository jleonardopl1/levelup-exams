import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';
import { Mail, Lock, User, Github, MailCheck, ArrowLeft } from 'lucide-react';
import { AUTH_UNAVAILABLE_MESSAGE, authAvailabilityMessage, emailAuthErrorMessage } from '@/lib/authService';
import { takeAfterLogin } from '@/lib/afterLogin';
import heroPattern from '@/assets/hero-pattern.png';
import ProfileCompletionModal from '@/components/ProfileCompletionModal';
import { supabase } from '@/integrations/supabase/client';
import Logo from '@/components/Logo';
import { z } from 'zod';
import { Link } from 'react-router-dom';
import { Smartphone } from 'lucide-react';
import { oauthErrorMessage, useAvailableSocialProviders, type SocialProviderId } from '@/lib/authProviders';

// Validation schemas
const emailSchema = z.string().trim().email({ message: "Email inválido" }).max(255);
const passwordSchema = z.string().min(6, { message: "Senha deve ter pelo menos 6 caracteres" }).max(128);
const displayNameSchema = z.string().trim().min(2, { message: "Nome deve ter pelo menos 2 caracteres" }).max(100).optional();

// Social provider icons
const GoogleIcon = () => (
  <svg className="w-5 h-5" viewBox="0 0 24 24">
    <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
    <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
    <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
    <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
  </svg>
);

const LinkedInIcon = () => (
  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
  </svg>
);

const MicrosoftIcon = () => (
  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
    <path d="M0 0h11.377v11.377H0zm12.623 0H24v11.377H12.623zM0 12.623h11.377V24H0zm12.623 0H24V24H12.623z"/>
  </svg>
);

const FacebookIcon = () => (
  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
  </svg>
);

const AppleIcon = () => (
  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
    <path d="M16.37 12.6c-.02-2.2 1.8-3.26 1.88-3.31-1.02-1.5-2.62-1.7-3.19-1.72-1.36-.14-2.65.8-3.34.8-.69 0-1.75-.78-2.88-.76-1.48.02-2.85.86-3.61 2.19-1.54 2.67-.39 6.62 1.11 8.79.73 1.06 1.6 2.25 2.75 2.21 1.1-.04 1.52-.71 2.85-.71 1.33 0 1.71.71 2.88.69 1.19-.02 1.94-1.08 2.67-2.15.84-1.23 1.19-2.42 1.21-2.48-.03-.01-2.32-.89-2.33-3.55zM14.17 6.13c.61-.74 1.02-1.76.91-2.78-.88.04-1.94.59-2.57 1.32-.56.65-1.06 1.69-.93 2.69.98.08 1.98-.5 2.59-1.23z"/>
  </svg>
);

const PROVIDER_ICONS: Record<SocialProviderId, () => JSX.Element> = {
  google: GoogleIcon,
  microsoft: MicrosoftIcon,
  apple: AppleIcon,
  github: () => <Github className="w-5 h-5" />,
  linkedin_oidc: LinkedInIcon,
  facebook: FacebookIcon,
};

export default function Auth() {
  const [isLogin, setIsLogin] = useState(true);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [isAdult, setIsAdult] = useState(false);
  const [loading, setLoading] = useState(false);
  const [profileToComplete, setProfileToComplete] = useState<string | null>(null);
  const { signIn, signUp, signInWithOAuth, requestPasswordReset, user } = useAuth();
  const social = useAvailableSocialProviders();
  const navigate = useNavigate();
  const userId = user?.id;

  // O avatar é opcional. A consulta ao perfil não decide se a sessão é válida.
  useEffect(() => {
    setProfileToComplete(null);
    if (!userId) return;
    let active = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    async function finishLogin(authenticatedId: string) {
      let needsAvatar = false;
      try {
        const { data: profile, error } = await supabase
          .from('profiles')
          .select('avatar_url')
          .eq('user_id', authenticatedId)
          .abortSignal(controller.signal)
          .maybeSingle();
        needsAvatar = !error && !!profile && !profile.avatar_url;
      } catch {
        // O aluno já entrou e poderá editar o perfil nas configurações.
      } finally {
        clearTimeout(timeout);
      }
      if (!active) return;
      if (needsAvatar) setProfileToComplete(authenticatedId);
      else navigate(takeAfterLogin('/'), { replace: true });
    }
    void finishLogin(userId);
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [userId, navigate]);

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailResult = emailSchema.safeParse(email);
    if (!emailResult.success) {
      toast.error(emailResult.error.errors[0].message);
      return;
    }
    setLoading(true);
    try {
      const { error } = await requestPasswordReset(emailResult.data);
      // A resposta para o endereço permanece igual exista ou não uma conta.
      const serviceMessage = authAvailabilityMessage(error);
      if (serviceMessage) {
        toast.error(serviceMessage);
        return;
      }
      setResetSentTo(emailResult.data);
    } catch (error) {
      toast.error(authAvailabilityMessage(error) ?? 'Não foi possível solicitar o e-mail. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      // Validate email
      const emailResult = emailSchema.safeParse(email);
      if (!emailResult.success) {
        toast.error(emailResult.error.errors[0].message);
        setLoading(false);
        return;
      }

      // Validate password
      const passwordResult = passwordSchema.safeParse(password);
      if (!passwordResult.success) {
        toast.error(passwordResult.error.errors[0].message);
        setLoading(false);
        return;
      }

      if (isLogin) {
        const { error } = await signIn(emailResult.data, password);
        if (error) throw error;
        toast.success('Login realizado com sucesso!');
      } else {
        // Validate display name for signup
        const nameResult = displayNameSchema.safeParse(displayName || undefined);
        if (displayName && !nameResult.success) {
          toast.error(nameResult.error.errors[0].message);
          setLoading(false);
          return;
        }

        if (!isAdult) {
          toast.error('O LevelUp Exams é para maiores de 18 anos. Confirme sua idade para criar a conta.');
          setLoading(false);
          return;
        }

        const { error } = await signUp(emailResult.data, password, displayName?.trim() || undefined, true);
        if (error) throw error;
        toast.success('Conta criada com sucesso!');
        // Profile modal will be shown via useEffect when user state updates
      }
    } catch (error: unknown) {
      toast.error(emailAuthErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const handleOAuthSignIn = async (provider: SocialProviderId) => {
    setLoading(true);
    try {
      const { error } = await signInWithOAuth(provider);
      if (error) throw error;
      // Sucesso: o navegador segue para o provedor (ou a sessão já foi criada).
    } catch (error: unknown) {
      toast.error(oauthErrorMessage(error));
    } finally {
      // Libera os botões: se o aluno voltar do provedor, a tela não fica travada.
      setLoading(false);
    }
  };

  const handleProfileComplete = () => {
    setProfileToComplete(null);
    navigate(takeAfterLogin('/'), { replace: true });
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 z-0">
        <img src={heroPattern} alt="" className="w-full h-full object-cover opacity-20" />
        <div className="absolute inset-0 bg-gradient-to-br from-primary/20 via-background to-background" />
      </div>
      
      <Card variant="elevated" className="w-full max-w-md z-10 animate-scale-in">
        <CardHeader className="text-center space-y-4">
          <div className="mx-auto">
            <Logo size="xl" showText={false} />
          </div>
          <CardTitle className="text-2xl font-display">
            {isLogin ? 'Bem-vindo de volta!' : 'Criar conta'}
          </CardTitle>
          <CardDescription>
            {isLogin ? 'Entre para continuar seus estudos na LevelUp Exams' : 'Comece sua jornada gamificada de estudos'}
          </CardDescription>
        </CardHeader>
        
        <CardContent className="space-y-6">
          {social.unavailable && !resetSentTo && (
            <div role="status" className="space-y-2 rounded-md border p-3 text-sm">
              <p>{AUTH_UNAVAILABLE_MESSAGE}</p>
              <Button type="button" variant="outline" size="sm" disabled={social.retrying}
                onClick={() => { void social.retry(); }}>
                {social.retrying ? 'Verificando…' : 'Tentar novamente'}
              </Button>
            </div>
          )}
          {!forgotMode && (social.loading ? (
            <div className="h-10 rounded-md bg-muted/50 animate-pulse" aria-label="Carregando opções de login" />
          ) : social.providers.length > 0 && (<>
            <div className={`grid gap-3 ${social.providers.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {social.providers.map((p, i) => {
                const Icon = PROVIDER_ICONS[p.id];
                const fullWidth = social.providers.length > 1 && social.providers.length % 2 === 1 && i === social.providers.length - 1;
                return (
                  <Button
                    key={p.id}
                    type="button"
                    variant="outline"
                    className={`gap-2 ${fullWidth ? 'col-span-2' : ''}`}
                    onClick={() => handleOAuthSignIn(p.id)}
                    disabled={loading}
                    title={p.id === 'microsoft' ? 'Contas Microsoft, Outlook, Hotmail e Live' : undefined}
                  >
                    <Icon />
                    {social.providers.length === 1 ? `Continuar com ${p.label}` : p.label}
                  </Button>
                );
              })}
            </div>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">ou</span>
            </div>
          </div>
          </>))}

          {forgotMode ? (
            resetSentTo ? (
              <div className="space-y-4 text-center" role="status">
                <MailCheck className="w-12 h-12 mx-auto text-primary" />
                <div>
                  <p className="font-semibold">Verifique seu e-mail</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Se existir uma conta para <strong>{resetSentTo}</strong>, você receberá um link para criar uma nova senha.
                    Confira também a caixa de spam.
                  </p>
                </div>
                <Button variant="outline" className="w-full" onClick={() => { setForgotMode(false); setResetSentTo(null); }}>
                  <ArrowLeft className="w-4 h-4 mr-2" /> Voltar para o login
                </Button>
              </div>
            ) : (
              <form onSubmit={handleForgotPassword} className="space-y-4">
                <div className="text-center">
                  <p className="font-semibold">Redefinir senha</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Informe o e-mail da sua conta. Enviaremos um link para você criar uma nova senha.
                  </p>
                </div>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <Input
                    type="email"
                    placeholder="seu@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoFocus
                    autoComplete="email"
                    className="pl-10"
                    aria-label="E-mail da conta"
                  />
                </div>
                <Button type="submit" variant="hero" size="lg" className="w-full" disabled={loading}>
                  {loading ? 'Enviando...' : 'Enviar link de redefinição'}
                </Button>
                <button
                  type="button"
                  onClick={() => setForgotMode(false)}
                  className="w-full text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  Voltar para o login
                </button>
              </form>
            )
          ) : (
            <>
          <form onSubmit={handleSubmit} className="space-y-4">
              {!isLogin && (
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <Input
                    placeholder="Seu nome"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="pl-10"
                  />
                </div>
              )}
              
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input
                  type="email"
                  placeholder="seu@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="pl-10"
                />
              </div>
              
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input
                  type="password"
                  placeholder="Sua senha"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  className="pl-10"
                />
              </div>
              
              {!isLogin && (
                <label htmlFor="adult-confirm" className="flex items-start gap-2 text-sm text-muted-foreground cursor-pointer">
                  <Checkbox
                    id="adult-confirm"
                    checked={isAdult}
                    onCheckedChange={(v) => setIsAdult(v === true)}
                    className="mt-0.5"
                  />
                  <span>Tenho 18 anos ou mais.</span>
                </label>
              )}

              {isLogin && (
                <div className="flex justify-end -mt-1">
                  <button
                    type="button"
                    onClick={() => { setForgotMode(true); setResetSentTo(null); }}
                    className="text-sm text-primary hover:underline"
                  >
                    Esqueci minha senha
                  </button>
                </div>
              )}
  
              <Button type="submit" variant="hero" size="lg" className="w-full" disabled={loading}>
                {loading ? 'Carregando...' : isLogin ? 'Entrar' : 'Criar conta'}
              </Button>
            </form>
  
            {isLogin && (
              <p className="mt-3 text-xs text-center text-muted-foreground">
                Criou a conta pelo Google? Use “Esqueci minha senha” para definir uma senha e entrar também com e-mail.
              </p>
            )}
            
            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={() => setIsLogin(!isLogin)}
                className="text-sm text-muted-foreground hover:text-primary transition-colors"
              >
                {isLogin ? 'Não tem conta? Cadastre-se' : 'Já tem conta? Entre'}
              </button>
            </div>
            </>
          )}

          <Link
            to="/instalar"
            className="flex items-center justify-center gap-2 text-xs text-muted-foreground hover:text-primary transition-colors"
          >
            <Smartphone className="w-4 h-4" /> Baixe o app no Android ou iPhone
          </Link>

          <p className="text-[11px] leading-snug text-center text-muted-foreground">
            Ao continuar, você concorda com os{' '}
            <Link to="/termos" className="underline hover:text-primary">Termos de Uso</Link> e a{' '}
            <Link to="/privacidade" className="underline hover:text-primary">Política de Privacidade</Link>.
            {' '}<Link to="/sobre" className="underline hover:text-primary">Conheça o LevelUp Exams</Link>
          </p>
        </CardContent>
      </Card>

      {userId && profileToComplete === userId && (
        <ProfileCompletionModal key={userId} open onComplete={handleProfileComplete} />
      )}
    </div>
  );
}
