-- =============================================================================
-- Ranking do Simulado Oficial desde o 1º candidato (decisão do dono, 04/12/2026)
--
-- Antes: get_mock_exam_standing só mostrava a posição com >= 20 candidatos do mesmo
-- cargo, e quem fez o simulado cedo ficava sem comparação nenhuma. Agora a posição
-- aparece desde o 1º candidato; até 20 a resposta leva partial = true para o app
-- avisar que o ranking ainda está se formando. A divisão Free (metade de cima ou de
-- baixo) e Plus (posição, percentil e habilitados) não muda. A resposta só traz contagens,
-- nunca nome ou nota de outra pessoa.
--
-- Compatível com o app antigo: enough_data continua vindo, agora sempre true.
-- Idempotente (CREATE OR REPLACE + REVOKE/GRANT).
-- =============================================================================
CREATE OR REPLACE FUNCTION public.get_mock_exam_standing(p_exam_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_exam public.mock_exams;
  v_n integer; v_better integer; v_approved integer;
  v_full_n constant integer := 20;
BEGIN
  SELECT * INTO v_exam FROM public.mock_exams
  WHERE id = p_exam_id AND user_id = auth.uid() AND finished_at IS NOT NULL;
  IF v_exam.id IS NULL THEN RETURN jsonb_build_object('error', 'not_found'); END IF;

  WITH best AS (
    SELECT user_id, max(score) AS score, bool_or(approved) AS approved
    FROM public.mock_exams
    WHERE module_id = v_exam.module_id AND cargo = v_exam.cargo
      AND finished_at > now() - interval '60 days' AND user_id <> v_exam.user_id
    GROUP BY user_id)
  SELECT count(*) + 1, count(*) FILTER (WHERE score > v_exam.score),
         count(*) FILTER (WHERE approved) + CASE WHEN v_exam.approved THEN 1 ELSE 0 END
    INTO v_n, v_better, v_approved FROM best;

  -- Free: só se está na metade de cima. Posição, percentil e habilitados são do Plus.
  IF public.get_user_tier(v_exam.user_id) <> 'plus' THEN
    RETURN jsonb_build_object('enough_data', true, 'partial', v_n < v_full_n, 'candidates', v_n,
      'detail', false, 'above_median', (v_better + 1) <= ceil(v_n / 2.0));
  END IF;
  RETURN jsonb_build_object('enough_data', true, 'partial', v_n < v_full_n, 'candidates', v_n,
    'detail', true, 'position', v_better + 1,
    'percentile', round(100.0 * (v_n - v_better - 1) / greatest(v_n - 1, 1)),
    'approved_share', round(100.0 * v_approved / v_n));
END;
$$;
REVOKE ALL ON FUNCTION public.get_mock_exam_standing(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_mock_exam_standing(uuid) TO authenticated;
