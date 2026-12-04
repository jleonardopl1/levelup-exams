-- =============================================================================
-- Limite diário do Free aplicado no servidor (achado da reunião de 04/12/2026)
--
-- O limite de 30 questões por dia do Free (src/config/plans.ts) só era checado no app:
-- increment_daily_usage apenas soma o consumo no fim do quiz, e validate_answer corrigia
-- qualquer quantidade. Quem chamasse a RPC direto respondia sem limite.
--
-- Agora validate_answer conta as tentativas do dia (UTC, o mesmo dia de
-- increment_daily_usage) e recusa com 'daily_limit' quando o aluno Free passa de
-- 35 = 30 questões novas + 5 revisões da fila diária do Free (get_review_queue), que
-- também passam por esta RPC. Plus, admin e respostas abaixo do teto não mudam.
--
-- Corpo idêntico ao de 20261115120000_plus_features_v1.sql + o bloco marcado "NOVO (D19)".
-- Idempotente (CREATE OR REPLACE, IF NOT EXISTS).
-- =============================================================================
CREATE INDEX IF NOT EXISTS idx_attempts_user_created
  ON public.user_question_attempts (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.validate_answer(p_question_id uuid, p_selected_index integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_correct integer;
  v_explicacao text;
  v_premium boolean;
  v_count integer;
  v_rate_limit constant integer := 60;
  v_window constant interval := interval '1 minute';
  v_free_daily_attempts constant integer := 35;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('error', 'Not authenticated');
  END IF;

  IF p_selected_index IS NULL OR p_selected_index < 0 OR p_selected_index > 10 THEN
    RETURN jsonb_build_object('error', 'Invalid answer');
  END IF;

  INSERT INTO public.rate_limits AS rl (identifier, endpoint, request_count, window_start)
  VALUES (v_user_id::text, 'validate_answer', 1, now())
  ON CONFLICT (identifier, endpoint) DO UPDATE SET
    request_count = CASE WHEN rl.window_start > now() - v_window THEN rl.request_count + 1 ELSE 1 END,
    window_start  = CASE WHEN rl.window_start > now() - v_window THEN rl.window_start ELSE now() END,
    updated_at = now()
  RETURNING request_count INTO v_count;

  IF v_count > v_rate_limit THEN
    RETURN jsonb_build_object('error', 'Rate limit exceeded. Please wait before trying again.');
  END IF;

  -- NOVO: questão de um Simulado Oficial ainda aberto do próprio aluno não é corrigida
  -- aqui (nem vira tentativa); o gabarito só sai por finish_mock_exam.
  IF EXISTS (
    SELECT 1 FROM public.mock_exam_items i
    JOIN public.mock_exams e ON e.id = i.exam_id
    WHERE i.question_id = p_question_id AND e.user_id = v_user_id AND e.finished_at IS NULL
  ) THEN
    RETURN jsonb_build_object('error', 'Question is part of an exam in progress');
  END IF;

  -- NOVO (D19): teto diário do Free no servidor (dia em UTC, como increment_daily_usage).
  -- As tentativas que finish_mock_exam grava (Simulado Oficial, cota própria) não contam. Elas
  -- nascem na mesma transação que fecha o simulado, logo created_at = finished_at (now());
  -- a prática na mesma questão, em outra chamada, tem outro horário e conta.
  IF public.get_user_tier(v_user_id) <> 'plus' AND NOT public.has_role(v_user_id, 'admin') THEN
    IF (SELECT count(*) FROM public.user_question_attempts a
        WHERE a.user_id = v_user_id
          AND a.created_at >= (now() AT TIME ZONE 'UTC')::date::timestamp AT TIME ZONE 'UTC'
          AND NOT EXISTS (
            SELECT 1 FROM public.mock_exam_items i JOIN public.mock_exams e ON e.id = i.exam_id
            WHERE e.user_id = v_user_id AND i.question_id = a.question_id
              AND e.finished_at = a.created_at)
       ) >= v_free_daily_attempts THEN
      RETURN jsonb_build_object('error', 'daily_limit');
    END IF;
  END IF;

  SELECT correta, explicacao, is_premium INTO v_correct, v_explicacao, v_premium
  FROM public.questions WHERE id = p_question_id;

  IF v_correct IS NULL THEN
    RETURN jsonb_build_object('error', 'Question not found');
  END IF;

  IF v_premium AND public.get_user_tier(v_user_id) <> 'plus'
     AND NOT public.has_role(v_user_id, 'admin') THEN
    RETURN jsonb_build_object('error', 'Question not found');
  END IF;

  INSERT INTO public.user_question_attempts (user_id, question_id, selected_index, is_correct)
  VALUES (v_user_id, p_question_id, p_selected_index, p_selected_index = v_correct);

  RETURN jsonb_build_object(
    'is_correct', p_selected_index = v_correct,
    'correct_index', v_correct,
    'explicacao', v_explicacao
  );
END;
$$;
REVOKE ALL ON FUNCTION public.validate_answer(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_answer(uuid, integer) TO authenticated;
