// The shared client owns the session, idempotency and same-tab recovery.
// Ordinary header sign-in never hands off a result.
(() => {
  'use strict';

  const button = document.getElementById('result-save-action');
  const status = document.getElementById('result-save-status');
  if (!button || !status) return;
  const panel = document.querySelector('.result-save');
  const api = window.MoonyFaceResults;
  const testId = 'kpopface';
  const messages = {
    ko: ['로그인하고 결과 저장', '저장 중…', '내 정보에 결과를 저장했어요.', '결과를 저장하지 못했어요.', '다시 시도', '이 결과를 삭제했거나 더 최근 결과를 저장했어요.', '내 정보에서 보기'],
    en: ['Sign in to save your result', 'Saving…', 'Result saved to your profile.', 'Could not save your result.', 'Try again', 'This result was deleted or replaced by a newer one.', 'View in my profile'],
    de: ['Anmelden und Ergebnis speichern', 'Wird gespeichert…', 'Ergebnis im Profil gespeichert.', 'Ergebnis konnte nicht gespeichert werden.', 'Erneut versuchen', 'Dieses Ergebnis wurde gelöscht oder durch ein neueres ersetzt.', 'Im Profil ansehen'],
    es: ['Inicia sesión para guardar el resultado', 'Guardando…', 'Resultado guardado en tu perfil.', 'No se pudo guardar el resultado.', 'Reintentar', 'Este resultado se eliminó o se reemplazó por uno más reciente.', 'Ver en mi perfil'],
    fr: ['Se connecter pour enregistrer le résultat', 'Enregistrement…', 'Résultat enregistré dans votre profil.', 'Impossible d’enregistrer le résultat.', 'Réessayer', 'Ce résultat a été supprimé ou remplacé par un résultat plus récent.', 'Voir dans mon profil'],
    id: ['Masuk untuk menyimpan hasil', 'Menyimpan…', 'Hasil tersimpan di profil Anda.', 'Hasil gagal disimpan.', 'Coba lagi', 'Hasil ini telah dihapus atau diganti dengan hasil yang lebih baru.', 'Lihat di profil saya'],
    ja: ['ログインして結果を保存', '保存中…', 'プロフィールに結果を保存しました。', '結果を保存できませんでした。', 'もう一度試す', 'この結果は削除されたか、新しい結果に置き換えられました。', 'プロフィールで見る'],
    nl: ['Log in om je resultaat op te slaan', 'Opslaan…', 'Resultaat opgeslagen in je profiel.', 'Opslaan van je resultaat is mislukt.', 'Opnieuw proberen', 'Dit resultaat is verwijderd of vervangen door een nieuwer resultaat.', 'Bekijk in mijn profiel'],
    pl: ['Zaloguj się i zapisz wynik', 'Zapisywanie…', 'Wynik zapisano w profilu.', 'Nie udało się zapisać wyniku.', 'Spróbuj ponownie', 'Ten wynik usunięto lub zastąpiono nowszym.', 'Zobacz w moim profilu'],
    pt: ['Entre para salvar o resultado', 'Salvando…', 'Resultado salvo no seu perfil.', 'Não foi possível salvar o resultado.', 'Tentar novamente', 'Este resultado foi excluído ou substituído por outro mais recente.', 'Ver no meu perfil'],
    ru: ['Войти и сохранить результат', 'Сохранение…', 'Результат сохранён в профиле.', 'Не удалось сохранить результат.', 'Повторить', 'Этот результат удалён или заменён более новым.', 'Посмотреть в профиле'],
    tr: ['Sonucu kaydetmek için giriş yap', 'Kaydediliyor…', 'Sonuç profiline kaydedildi.', 'Sonuç kaydedilemedi.', 'Tekrar dene', 'Bu sonuç silindi veya daha yeni bir sonuçla değiştirildi.', 'Profilimde görüntüle'],
    uk: ['Увійти та зберегти результат', 'Збереження…', 'Результат збережено у профілі.', 'Не вдалося зберегти результат.', 'Спробувати ще раз', 'Цей результат видалено або замінено новішим.', 'Переглянути в профілі'],
    vi: ['Đăng nhập để lưu kết quả', 'Đang lưu…', 'Đã lưu kết quả vào hồ sơ.', 'Không thể lưu kết quả.', 'Thử lại', 'Kết quả này đã bị xóa hoặc thay thế bằng kết quả mới hơn.', 'Xem trong hồ sơ của tôi'],
    zh: ['登录并保存结果', '正在保存…', '结果已保存到个人资料。', '无法保存结果。', '重试', '此结果已被删除或替换为更新的结果。', '在个人资料中查看']
  };
  const [signIn, saving, saved, failed, retry, retired, viewProfile] = messages[document.documentElement.lang] || messages.en;
  const profilePath = '/auth/profile#test-results';
  const profileLink = document.createElement('a');
  profileLink.className = 'result-save-profile';
  profileLink.href = profilePath;
  profileLink.textContent = viewProfile;
  let current = null;
  let analyzing = false;
  let epoch = 0;
  let resuming = false;
  let awaitingSession = false;
  let redirected = false;

  function setStatus(message) {
    profileLink.remove();
    status.textContent = message;
  }

  function render(message, action) {
    setStatus(message);
    button.hidden = !action;
    button.disabled = !action;
    button.textContent = action === 'login' ? signIn : action ? retry : '';
    button.onclick = action === 'resume' ? resume : action ? () => submit(action) : null;
  }

  function resetPanel() {
    if (!awaitingSession) return;
    awaitingSession = false;
    document.querySelector('.result-agency-ranking').after(panel);
    render('');
  }

  function clear() {
    analyzing = false;
    ++epoch;
    resuming = false;
    current = null;
    resetPanel();
    render('');
    clearFaceResult();
  }

  function apply(outcome, operation) {
    switch (outcome) {
      case 'changed':
        clear();
        break;
      case 'saved':
        render(saved);
        status.after(profileLink);
        if (current.origin === 'login' && !redirected) {
          redirected = true;
          location.replace(profilePath);
        }
        break;
      case 'guest':
      case 'cancelled':
        render('', 'login');
        break;
      case 'stale':
        render(retired);
        break;
      case 'invalid':
        render(failed);
        break;
      default:
        render(failed, operation);
    }
  }

  async function submit(operation) {
    if (!current || redirected) return;
    const turn = ++epoch;
    const interactive = !button.hidden;
    button.disabled = true;
    button.onclick = null;
    setStatus(operation === 'save' ? saving : '');
    let response;
    try {
      response = await api[operation](current.result);
    } catch {
      response = { status: 'failed' };
    }
    if (turn !== epoch) return;
    // A successful login launch is a navigation, not a successful save.
    if (operation === 'login' && !response?.status) return;
    apply(response?.status, operation);
    if (interactive && current && !redirected) (button.hidden ? status : button).focus();
  }

  function start() {
    discard();
    analyzing = true;
  }

  function complete(resultType, displayName) {
    analyzing = false;
    ++epoch;
    resuming = false;
    let completionId;
    try { completionId = api.createCompletionId(); }
    catch { return render(failed); }
    const result = { testId, resultType, displayName, completionId };
    current = { result, origin: 'auto' };
    submit('save');
  }

  function discard() {
    ++epoch;
    const id = current?.result.completionId;
    if (id) api.discard(testId, id);
    if (current || resuming || awaitingSession) clear();
  }

  async function resume() {
    if (resuming || redirected) return;
    resuming = true;
    button.disabled = true;
    const turn = ++epoch;
    let restored;
    try {
      restored = await api.resume(testId);
    } catch {
      restored = { status: 'failed' };
    } finally {
      if (turn === epoch) resuming = false;
    }
    if (turn !== epoch) return;
    if (restored?.status === 'failed' && !restored.result) {
      // An unverified session cannot reveal a result or start a new login.
      clear();
      awaitingSession = true;
      document.querySelector('.image-upload-wrap').before(panel);
      render(failed, 'resume');
      button.focus();
      return;
    }
    resetPanel();
    if (!restored) {
      if (button.onclick) button.disabled = false;
      return;
    }
    if (restored.status === 'changed') return clear();
    const { result, origin } = restored;
    if (result?.testId !== testId || !['sm', 'jyp', 'yg'].includes(result.resultType) ||
        !['auto', 'login'].includes(origin)) return;
    const sameDocument = current?.result.completionId === result.completionId;
    current = { result, origin };
    restoreFaceResult(result, sameDocument);
    // resume already handled the write, including a retry after refresh.
    apply(restored.status, 'save');
    if (!redirected) (button.hidden ? status : button).focus({ preventScroll: true });
  }

  window.KpopfaceResults = { start, complete, discard };
  if (!api) return;
  api.onClear(clear);
  // Before a completion exists the shared client has no session to recheck.
  // Cancel an unfinished run if the header observes a different account.
  let session;
  window.MoonyAuth?.subscribe(next => {
    if (analyzing && session && session.user?.id !== next.user?.id) clear();
    session = next;
  });
  window.addEventListener('pagehide', () => {
    if (analyzing) clear();
    ++epoch;
    resuming = false;
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) resume();
  });
  resume();
})();
