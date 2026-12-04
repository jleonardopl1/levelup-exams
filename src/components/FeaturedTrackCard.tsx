import { Link } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { CalendarClock, ChevronRight, Map as MapIcon, Radar, Timer } from 'lucide-react';
import { daysUntil, useStudyTracks } from '@/hooks/useStudyTracks';

const MAX_TRACKS = 3;

/**
 * Seção principal da tela inicial (reunião de 04/12/2026): as trilhas dos concursos reais
 * vêm primeiro, com a contagem até a prova e os dois caminhos de estudo (trilha e Simulado
 * Oficial), e o Radar logo abaixo para quem procura outro concurso.
 */
export function FeaturedTrackCard() {
  const { data: tracks, isLoading } = useStudyTracks();
  const upcoming = (tracks ?? [])
    .map((t) => ({ t, days: daysUntil(t.exam_date) }))
    .filter((x) => x.days === null || x.days >= 0)
    .sort((a, b) => (a.days ?? 9999) - (b.days ?? 9999))
    .slice(0, MAX_TRACKS);

  if (isLoading) return null;

  return (
    <section aria-labelledby="concursos-titulo" className="space-y-3">
      <div className="flex items-end justify-between">
        <h2 id="concursos-titulo" className="font-display font-bold text-lg text-foreground">Seu concurso</h2>
        <Link to="/trilhas" className="text-sm text-primary hover:underline">Ver todas as trilhas</Link>
      </div>

      {upcoming.map(({ t, days }) => (
        <Card key={t.id} variant="primary" className="overflow-hidden">
          <CardContent className="p-5 space-y-4">
            <Link to={`/trilhas/${t.slug}`} className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                <MapIcon className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs text-primary-foreground/80">Trilha do concurso · {t.banca}</p>
                <p className="font-display font-bold text-lg leading-tight">{t.short_name}</p>
                {days !== null && (
                  <p className="flex items-center gap-1 text-sm text-primary-foreground/90 mt-1">
                    <CalendarClock className="w-4 h-4" aria-hidden="true" />
                    {days === 0 ? 'Prova hoje' : days === 1 ? 'Prova amanhã' : `${days} dias para a prova`}
                  </p>
                )}
              </div>
              <ChevronRight className="w-5 h-5 shrink-0" aria-hidden="true" />
            </Link>
            <div className="grid grid-cols-2 gap-2">
              <Button asChild variant="secondary" size="sm">
                <Link to={`/trilhas/${t.slug}`}>Estudar hoje</Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="bg-white/10 border-white/30 text-primary-foreground hover:bg-white/20 hover:text-primary-foreground">
                <Link to={`/trilhas/${t.slug}/simulado`}><Timer className="w-4 h-4 mr-1" aria-hidden="true" /> Simulado Oficial</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}

      <Link to="/radar" className="block">
        <Card variant="elevated">
          <CardContent className="p-4 flex items-center gap-3">
            <Radar className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-sm">
                {upcoming.length ? 'Estuda para outro concurso?' : 'Encontre o seu concurso'}
              </p>
              <p className="text-xs text-muted-foreground">Veja os concursos em andamento no Radar e siga os seus.</p>
            </div>
            <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden="true" />
          </CardContent>
        </Card>
      </Link>
    </section>
  );
}
