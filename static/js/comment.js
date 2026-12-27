(function () {
'use strict';

// 다국어 메시지 사전
const MESSAGES = {
    ko: {
        reply_empty: "답글 내용을 입력해 주세요.",
        nickname_empty: "댓글이나 답글을 쓰려면 내 정보에서 닉네임을 설정하세요.",
        content_empty: "댓글 내용을 입력해 주세요.",
        comment_too_long: "댓글은 500자 이내로 작성해주세요.",
        edit_prompt: "수정할 내용을 입력해주세요:",
        delete_success: "댓글이 삭제되었습니다.",
        deleted_comment: "삭제된 댓글입니다.",
        update_success: "댓글이 수정되었습니다.",
        post_success: "댓글을 등록했어요.",
        cancelled: "로그인을 취소했어요. 초안은 그대로예요.",
        reply_success: "답글을 등록했어요.",
        missing_parent: "답글을 달 원글을 확인해 주세요.",
        reply_placeholder: "답글을 입력해 주세요. (최대 500자)",
        list_failed: "댓글 목록을 다시 불러오지 못했습니다.",
        fail: "오류가 발생했습니다.",
        reply: "답글",
        reply_to: "{nickname}님에게 답글",
        cancel_reply: "답글 취소",
        comment_options: "댓글 옵션 더보기",
        previous_page: "이전 페이지",
        next_page: "다음 페이지",
        page_number: "{page}페이지"
    },
    en: {
        reply_empty: "Enter a reply.",
        nickname_empty: "Set a nickname in your profile before posting a comment or reply.",
        content_empty: "Enter a comment.",
        comment_too_long: "Comment must be within 500 characters.",
        edit_prompt: "Enter new content:",
        delete_success: "Comment deleted.",
        deleted_comment: "This comment was deleted.",
        update_success: "Comment updated.",
        post_success: "Comment posted.",
        cancelled: "Sign-in canceled. Your draft is still here.",
        reply_success: "Reply posted.",
        missing_parent: "Check the comment you’re replying to.",
        reply_placeholder: "Write your reply. (Max 500 chars)",
        list_failed: "The comment list could not be refreshed.",
        fail: "An error occurred.",
        reply: "Reply",
        reply_to: "Reply to {nickname}",
        cancel_reply: "Cancel reply",
        comment_options: "Comment options",
        previous_page: "Previous page",
        next_page: "Next page",
        page_number: "Page {page}"
    },
    ja: {
        reply_empty: "返信を入力してください。",
        nickname_empty: "コメントや返信をするには、マイページでニックネームを設定してください。",
        content_empty: "コメントを入力してください。",
        comment_too_long: "コメントは500文字以内で入力してください。",
        edit_prompt: "修正する内容を入力してください：",
        delete_success: "コメントが削除されました。",
        deleted_comment: "削除されたコメントです。",
        update_success: "コメントが修正されました。",
        post_success: "コメントを登録しました。",
        cancelled: "ログインを取り消しました。下書きは残っています。",
        reply_success: "返信を登録しました。",
        missing_parent: "返信先のコメントを確認してください。",
        reply_placeholder: "返信を入力してください。（最大500文字）",
        list_failed: "コメント一覧を再読み込みできませんでした。",
        fail: "エラーが発生しました。",
        reply: "返信",
        reply_to: "{nickname}さんに返信",
        cancel_reply: "返信をやめる",
        comment_options: "コメントのオプション",
        previous_page: "前のページ",
        next_page: "次のページ",
        page_number: "{page}ページ"
    },
    zh: {
        reply_empty: "请输入回复内容。",
        nickname_empty: "请先在个人资料中设置昵称，再发表评论或回复。",
        content_empty: "请输入评论内容。",
        comment_too_long: "评论请控制在500字以内。",
        edit_prompt: "请输入修改内容：",
        delete_success: "评论已删除。",
        deleted_comment: "该评论已删除。",
        update_success: "评论已修改。",
        post_success: "评论已发布。",
        cancelled: "已取消登录。草稿已保留。",
        reply_success: "回复已发布。",
        missing_parent: "请确认要回复的评论。",
        reply_placeholder: "请输入回复。（最多500字）",
        list_failed: "无法刷新评论列表。",
        fail: "发生错误。",
        reply: "回复",
        reply_to: "回复 {nickname}",
        cancel_reply: "取消回复",
        comment_options: "评论选项",
        previous_page: "上一页",
        next_page: "下一页",
        page_number: "第 {page} 页"
    },
    es: {
        reply_empty: "Escribe una respuesta.",
        nickname_empty: "Elige un apodo en tu perfil para comentar o responder.",
        content_empty: "Escribe un comentario.",
        comment_too_long: "Máx 500 caracteres.",
        edit_prompt: "Ingresa nuevo contenido:",
        delete_success: "Eliminado.",
        deleted_comment: "Este comentario fue eliminado.",
        update_success: "Actualizado.",
        post_success: "Comentario publicado.",
        cancelled: "Se canceló el inicio de sesión. Tu borrador sigue aquí.",
        reply_success: "Respuesta publicada.",
        missing_parent: "Comprueba a qué comentario respondes.",
        reply_placeholder: "Escribe tu respuesta. (Máx. 500 caracteres)",
        list_failed: "No se pudo actualizar la lista de comentarios.",
        fail: "Error.",
        reply: "Responder",
        reply_to: "Responder a {nickname}",
        cancel_reply: "Cancelar respuesta",
        comment_options: "Opciones del comentario",
        previous_page: "Página anterior",
        next_page: "Página siguiente",
        page_number: "Página {page}"
    },
    fr: {
        reply_empty: "Saisissez une réponse.",
        nickname_empty: "Choisissez un pseudo dans votre profil pour commenter ou répondre.",
        content_empty: "Saisissez un commentaire.",
        comment_too_long: "Max 500 caractères.",
        edit_prompt: "Nouveau contenu :",
        delete_success: "Supprimé.",
        deleted_comment: "Ce commentaire a été supprimé.",
        update_success: "Mis à jour.",
        post_success: "Commentaire publié.",
        cancelled: "Connexion annulée. Votre brouillon est conservé.",
        reply_success: "Réponse publiée.",
        missing_parent: "Vérifiez le commentaire auquel vous répondez.",
        reply_placeholder: "Saisissez votre réponse. (500 caractères max.)",
        list_failed: "Impossible de rafraîchir la liste des commentaires.",
        fail: "Erreur.",
        reply: "Répondre",
        reply_to: "Répondre à {nickname}",
        cancel_reply: "Annuler la réponse",
        comment_options: "Options du commentaire",
        previous_page: "Page précédente",
        next_page: "Page suivante",
        page_number: "Page {page}"
    },
    de: {
        reply_empty: "Gib eine Antwort ein.",
        nickname_empty: "Lege in deinem Profil einen Spitznamen fest, um zu kommentieren oder zu antworten.",
        content_empty: "Gib einen Kommentar ein.",
        comment_too_long: "Max 500 Zeichen.",
        edit_prompt: "Neuer Inhalt:",
        delete_success: "Gelöscht.",
        deleted_comment: "Dieser Kommentar wurde gelöscht.",
        update_success: "Aktualisiert.",
        post_success: "Kommentar veröffentlicht.",
        cancelled: "Anmeldung abgebrochen. Dein Entwurf bleibt erhalten.",
        reply_success: "Antwort veröffentlicht.",
        missing_parent: "Prüfe, auf welchen Kommentar du antwortest.",
        reply_placeholder: "Schreibe deine Antwort. (Max. 500 Zeichen)",
        list_failed: "Die Kommentarliste konnte nicht aktualisiert werden.",
        fail: "Fehler.",
        reply: "Antworten",
        reply_to: "Antwort an {nickname}",
        cancel_reply: "Antwort abbrechen",
        comment_options: "Kommentaroptionen",
        previous_page: "Vorherige Seite",
        next_page: "Nächste Seite",
        page_number: "Seite {page}"
    },
    id: {
        reply_empty: "Tulis balasan.",
        nickname_empty: "Atur nama panggilan di profil untuk berkomentar atau membalas.",
        content_empty: "Tulis komentar.",
        comment_too_long: "Maks 500 karakter.",
        edit_prompt: "Konten baru:",
        delete_success: "Dihapus.",
        deleted_comment: "Komentar ini telah dihapus.",
        update_success: "Diperbarui.",
        post_success: "Komentar terkirim.",
        cancelled: "Proses masuk dibatalkan. Draf Anda tetap ada.",
        reply_success: "Balasan terkirim.",
        missing_parent: "Periksa komentar yang ingin Anda balas.",
        reply_placeholder: "Tulis balasan Anda. (Maks. 500 karakter)",
        list_failed: "Daftar komentar tidak dapat dimuat ulang.",
        fail: "Kesalahan.",
        reply: "Balas",
        reply_to: "Balas {nickname}",
        cancel_reply: "Batalkan balasan",
        comment_options: "Opsi komentar",
        previous_page: "Halaman sebelumnya",
        next_page: "Halaman berikutnya",
        page_number: "Halaman {page}"
    },
    vi: {
        reply_empty: "Nhập câu trả lời.",
        nickname_empty: "Đặt biệt danh trong hồ sơ để bình luận hoặc trả lời.",
        content_empty: "Nhập bình luận.",
        comment_too_long: "Tối đa 500 ký tự.",
        edit_prompt: "Nội dung mới:",
        delete_success: "Đã xóa.",
        deleted_comment: "Bình luận này đã bị xóa.",
        update_success: "Đã cập nhật.",
        post_success: "Đã đăng bình luận.",
        cancelled: "Đã hủy đăng nhập. Bản nháp của bạn vẫn còn.",
        reply_success: "Đã đăng câu trả lời.",
        missing_parent: "Kiểm tra bình luận bạn muốn trả lời.",
        reply_placeholder: "Nhập câu trả lời. (Tối đa 500 ký tự)",
        list_failed: "Không thể tải lại danh sách bình luận.",
        fail: "Lỗi.",
        reply: "Trả lời",
        reply_to: "Trả lời {nickname}",
        cancel_reply: "Hủy trả lời",
        comment_options: "Tùy chọn bình luận",
        previous_page: "Trang trước",
        next_page: "Trang sau",
        page_number: "Trang {page}"
    },
    // Fallback for others (simple English map)
    pl: { reply_empty: "Wpisz odpowiedź.", nickname_empty: "Ustaw pseudonim w profilu, aby komentować lub odpowiadać.", content_empty: "Wpisz komentarz.", comment_too_long: "Maks 500 znaków.", edit_prompt: "Nowa treść:", delete_success: "Usunięto.", deleted_comment: "Ten komentarz został usunięty.", update_success: "Zaktualizowano.", post_success: "Opublikowano komentarz.", cancelled: "Anulowano logowanie. Szkic został zachowany.", reply_success: "Opublikowano odpowiedź.", missing_parent: "Sprawdź, na który komentarz odpowiadasz.", reply_placeholder: "Wpisz odpowiedź. (Maks. 500 znaków)", list_failed: "Nie udało się odświeżyć listy komentarzy.", fail: "Błąd.", reply: "Odpowiedz", reply_to: "Odpowiedź do {nickname}", cancel_reply: "Anuluj odpowiedź", comment_options: "Opcje komentarza", previous_page: "Poprzednia strona", next_page: "Następna strona", page_number: "Strona {page}" },
    nl: { reply_empty: "Vul een antwoord in.", nickname_empty: "Stel in je profiel een bijnaam in om een reactie of antwoord te plaatsen.", content_empty: "Vul een reactie in.", comment_too_long: "Max 500 tekens.", edit_prompt: "Nieuwe inhoud:", delete_success: "Verwijderd.", deleted_comment: "Deze reactie is verwijderd.", update_success: "Aangepast.", post_success: "Reactie geplaatst.", cancelled: "Inloggen geannuleerd. Je concept is bewaard.", reply_success: "Antwoord geplaatst.", missing_parent: "Controleer op welke reactie je antwoordt.", reply_placeholder: "Schrijf je antwoord. (Max. 500 tekens)", list_failed: "De lijst met reacties kon niet worden vernieuwd.", fail: "Fout.", reply: "Reageren", reply_to: "Reageren op {nickname}", cancel_reply: "Antwoord annuleren", comment_options: "Reactieopties", previous_page: "Vorige pagina", next_page: "Volgende pagina", page_number: "Pagina {page}" },
    pt: { reply_empty: "Escreva uma resposta.", nickname_empty: "Defina um apelido no seu perfil para comentar ou responder.", content_empty: "Escreva um comentário.", comment_too_long: "Máx 500 caracteres.", edit_prompt: "Novo conteúdo:", delete_success: "Removido.", deleted_comment: "Este comentário foi removido.", update_success: "Atualizado.", post_success: "Comentário publicado.", cancelled: "Login cancelado. Seu rascunho foi mantido.", reply_success: "Resposta publicada.", missing_parent: "Confira a qual comentário você está respondendo.", reply_placeholder: "Escreva sua resposta. (Máx. 500 caracteres)", list_failed: "Não foi possível atualizar a lista de comentários.", fail: "Erro.", reply: "Responder", reply_to: "Responder a {nickname}", cancel_reply: "Cancelar resposta", comment_options: "Opções do comentário", previous_page: "Página anterior", next_page: "Página seguinte", page_number: "Página {page}" },
    ru: { reply_empty: "Введите ответ.", nickname_empty: "Укажите ник в профиле, чтобы оставлять комментарии и ответы.", content_empty: "Введите комментарий.", comment_too_long: "Макс 500.", edit_prompt: "Новый текст:", delete_success: "Удалено.", deleted_comment: "Этот комментарий удалён.", update_success: "Обновлено.", post_success: "Комментарий опубликован.", cancelled: "Вход отменён. Черновик сохранён.", reply_success: "Ответ опубликован.", missing_parent: "Проверьте, на какой комментарий вы отвечаете.", reply_placeholder: "Напишите ответ. (Макс. 500 символов)", list_failed: "Не удалось обновить список комментариев.", fail: "Ошибка.", reply: "Ответить", reply_to: "Ответ {nickname}", cancel_reply: "Отменить ответ", comment_options: "Действия с комментарием", previous_page: "Предыдущая страница", next_page: "Следующая страница", page_number: "Страница {page}" },
    tr: { reply_empty: "Bir yanıt yazın.", nickname_empty: "Yorum yapmak veya yanıtlamak için profilinde bir takma ad belirle.", content_empty: "Bir yorum yazın.", comment_too_long: "Maks 500.", edit_prompt: "Yeni içerik:", delete_success: "Silindi.", deleted_comment: "Bu yorum silindi.", update_success: "Güncellendi.", post_success: "Yorum yayımlandı.", cancelled: "Giriş iptal edildi. Taslağınız korundu.", reply_success: "Yanıt yayımlandı.", missing_parent: "Yanıtladığınız yorumu kontrol edin.", reply_placeholder: "Yanıtınızı yazın. (En fazla 500 karakter)", list_failed: "Yorum listesi yenilenemedi.", fail: "Hata.", reply: "Yanıtla", reply_to: "{nickname} kişisine yanıt", cancel_reply: "Yanıtı iptal et", comment_options: "Yorum seçenekleri", previous_page: "Önceki sayfa", next_page: "Sonraki sayfa", page_number: "Sayfa {page}" },
    uk: { reply_empty: "Введіть відповідь.", nickname_empty: "Укажіть нік у профілі, щоб коментувати або відповідати.", content_empty: "Введіть коментар.", comment_too_long: "Макс 500.", edit_prompt: "Новий текст:", delete_success: "Видалено.", deleted_comment: "Цей коментар видалено.", update_success: "Оновлено.", post_success: "Коментар опубліковано.", cancelled: "Вхід скасовано. Чернетку збережено.", reply_success: "Відповідь опубліковано.", missing_parent: "Перевірте, на який коментар ви відповідаєте.", reply_placeholder: "Напишіть відповідь. (Макс. 500 символів)", list_failed: "Не вдалося оновити список коментарів.", fail: "Помилка.", reply: "Відповісти", reply_to: "Відповідь для {nickname}", cancel_reply: "Скасувати відповідь", comment_options: "Дії з коментарем", previous_page: "Попередня сторінка", next_page: "Наступна сторінка", page_number: "Сторінка {page}" }
};

// 현재 언어 감지 및 메시지 반환 함수
function t(key, params = {}) {
    let lang = document.documentElement.lang || 'en';
    if (!MESSAGES[lang]) lang = 'en';
    let msg = MESSAGES[lang][key] || MESSAGES['en'][key];
    Object.keys(params).forEach(param => {
        msg = msg.replace(`{${param}}`, () => params[param]);
    });
    return msg;
}

const ITEMS_PER_PAGE = 10;
const COMMENT_AD_ANCHOR_ID = 1752;
let currentPage = 1;
let latestCommentsRequest = 0;

function renderCommentAdSlot() {
    const placement = document.documentElement.lang === 'ko'
        ? '댓글 목록 중간 광고 슬롯'
        : 'Comment list inline ad slot';

    return `
    <div class="ad-inline-slot comment-ad-slot" data-ad-placement="${escapeHtml(placement)}" aria-label="${escapeHtml(placement)}">
        <ins class="adsbygoogle"
             style="display:block"
             data-ad-client="ca-pub-8955182453510440"
             data-ad-slot="3138863990"
             data-ad-format="auto"
             data-full-width-responsive="false"></ins>
    </div>`;
}

function renderPagination(totalCount, page) {
    const paginationEl = document.getElementById('pagination-container');
    const numbersEl = document.getElementById('page-numbers');
    if (!paginationEl || !numbersEl) return;

    const prevBtn = paginationEl.querySelector('.prev');
    const nextBtn = paginationEl.querySelector('.next');
    const totalPages = Math.ceil(totalCount / ITEMS_PER_PAGE);
    const focused = document.activeElement;
    paginationEl.style.display = totalPages ? 'flex' : 'none';
    prevBtn.setAttribute('aria-label', t('previous_page'));
    nextBtn.setAttribute('aria-label', t('next_page'));
    prevBtn.disabled = page <= 1;
    nextBtn.disabled = page >= totalPages;
    prevBtn.onclick = () => fetchComments(page - 1);
    nextBtn.onclick = () => fetchComments(page + 1);

    if (!totalPages) {
        numbersEl.replaceChildren();
        return;
    }

    const restoreFocus = focused && (numbersEl.contains(focused)
        || (focused === prevBtn && prevBtn.disabled) || (focused === nextBtn && nextBtn.disabled));
    const pageButton = (number) => {
        const isCurrent = number === page;
        return `<button type="button" class="page-btn${isCurrent ? ' active' : ''}"
            aria-label="${escapeHtml(t('page_number', { page: number }))}"${isCurrent ? ' aria-current="page"' : ''}
            onclick="fetchComments(${number})">${number}</button>`;
    };
    const endPage = Math.min(totalPages, Math.max(1, page - 2) + 4);
    const startPage = Math.max(1, endPage - 4);
    let html = '';

    if (startPage > 1) {
        html += pageButton(1);
        if (startPage > 2) html += '<span class="page-dots" aria-hidden="true">...</span>';
    }
    for (let number = startPage; number <= endPage; number++) {
        html += pageButton(number);
    }
    if (endPage < totalPages) {
        if (endPage < totalPages - 1) html += '<span class="page-dots" aria-hidden="true">...</span>';
        html += pageButton(totalPages);
    }

    numbersEl.innerHTML = html;
    if (restoreFocus) numbersEl.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
}

// Account-specific prompts. Existing comment strings below retain each locale's wording.
const actions = {
    ko: ['등록하려면 로그인해 주세요.','수정','삭제','삭제할까요?','다시 불러오기','아직 댓글이 없습니다.'],
    en: ['Sign in to post.','Edit','Delete','Delete this comment?','Retry','No comments yet.'],
    ja: ['投稿するにはログインしてください。','編集','削除','削除しますか？','再試行','まだコメントはありません。'],
    zh: ['请登录后发布。','编辑','删除','确认删除吗？','重试','还没有评论。'],
    es: ['Inicia sesión para publicar.','Editar','Eliminar','¿Eliminar el comentario?','Reintentar','Aún no hay comentarios.'],
    fr: ['Connectez-vous pour publier.','Modifier','Supprimer','Supprimer ce commentaire ?','Réessayer','Aucun commentaire.'],
    de: ['Zum Veröffentlichen anmelden.','Bearbeiten','Löschen','Kommentar löschen?','Erneut versuchen','Noch keine Kommentare.'],
    id: ['Masuk untuk mengirim.','Edit','Hapus','Hapus komentar ini?','Coba lagi','Belum ada komentar.'],
    vi: ['Đăng nhập để đăng bài.','Sửa','Xóa','Xóa bình luận này?','Thử lại','Chưa có bình luận.'],
    nl: ['Log in om te plaatsen.','Bewerken','Verwijderen','Reactie verwijderen?','Opnieuw proberen','Nog geen reacties.'],
    pl: ['Zaloguj się, aby opublikować.','Edytuj','Usuń','Usunąć komentarz?','Spróbuj ponownie','Brak komentarzy.'],
    pt: ['Entre para publicar.','Editar','Excluir','Excluir comentário?','Tentar novamente','Ainda não há comentários.'],
    ru: ['Войдите, чтобы опубликовать.','Изменить','Удалить','Удалить комментарий?','Повторить','Пока нет комментариев.'],
    tr: ['Yayımlamak için giriş yapın.','Düzenle','Sil','Yorum silinsin mi?','Tekrar dene','Henüz yorum yok.'],
    uk: ['Увійдіть, щоб опублікувати.','Редагувати','Видалити','Видалити коментар?','Повторити','Коментарів ще немає.']
};
const lang = document.documentElement.lang;
const [invite, editLabel, deleteLabel, confirmDelete, retryLabel, emptyLabel] = actions[lang] || actions.en;
const field = id => document.getElementById(id);
const auth = window.MoonyAuth;
const returnState = window.KpopfaceReturn;
const validId = id => typeof id === 'string' && /^[1-9]\d{0,18}$/.test(id);
const memberId = session => typeof session?.user?.id === 'string' && /^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(session.user.id)
    ? session.user.id : null;
function sessionNickname(session) {
    const name = session?.nickname;
    return typeof name === 'string' && name.trim() && !/[\x00-\x1f\x7f]/.test(name)
        && Array.from(name).length <= 20 ? name : null;
}
let actor = null;
let profileName = null;
let profileRevision = 0;
let pausedDraft = null;
let epoch = 0;
let suspended = false;
let subscribed = false;
let validating = false;
let posting = null;
let savedAnchor = null;
let comments = [];
let replyingToId = null;
// Unselected replies stay in this document only, never in the login handoff.
const replyDrafts = new Map();
let originalDraft = '';
let missingParent = false;
let loginPending = false;
let placeholder;
let savedNotice;
let pendingReturn = null;
let pendingFocus = null;
let retryPage = 1;

function alignComment(item, offset) {
    const delta = item.getBoundingClientRect().top - offset;
    if (Math.abs(delta) > 0.5) window.scrollBy({ top: delta, behavior: 'instant' });
}

function focusIsIdle() {
    return !document.activeElement || document.activeElement === document.body;
}

function restoreRowFocus() {
    if (!pendingFocus) return;
    const item = field(pendingFocus.id);
    if (!item || !focusIsIdle()) {
        pendingFocus = null;
        return;
    }
    if (suspended || document.hidden || document.hasFocus?.() === false) return;
    const control = pendingFocus.control;
    pendingFocus = null;
    const target = (control && (item.querySelector(control) || item.querySelector('.btn-reply'))) || item;
    target.focus({ preventScroll: true });
}

// Measure each synchronous mutation separately, including a late list response.
// Native anchoring and any movement while waiting have already affected the rect.
function keepReading(change) {
    const active = document.activeElement;
    const row = active?.closest?.('.comment-item');
    const control = row && active !== row
        ? (active === row.querySelector('.btn-reply') ? '.btn-reply' : '.btn-more') : null;
    const reading = returnState.visible?.(row);
    change();
    const item = reading && field('comment-' + reading.anchor);
    if (item) alignComment(item, reading.offset);
    if (row && active.isConnected === false) pendingFocus = { id: row.id, control };
    restoreRowFocus();
}

function takeReturn() {
    const hint = returnState.take();
    const draft = returnState.takeDraft?.();
    if (hint) window.KpopfaceFreeResult?.restore(hint.screen);
    if (!hint && !draft) return;
    pendingReturn = { ...hint, scroll: window.scrollY, confirmation: null };
    if (draft) {
        // Never consume a scoped return through the legacy reply-only path.
        Object.assign(pendingReturn, { draft, page: draft.page, anchor: draft.parent,
            reply: false, expires: draft.expires });
    }
}

// A return can only lose its reply intent. A later sign-in cannot revive it.
function observeReturnMember(session) {
    const hint = pendingReturn;
    const next = memberId(session);
    if (hint?.draft) {
        // The shared client publishes a guest boundary even when a replacement
        // approval belongs to the same user. A late response cannot undo it.
        const name = sessionNickname(session);
        if ((!next && session?.user !== null) || (next && !name)
            || ('member' in hint && (hint.member !== next || hint.name !== name))) {
            pendingReturn = null;
            return;
        }
        hint.member = next;
        hint.name = name;
        hint.confirmation ??= confirmDraft(hint.draft.returnId);
        return;
    }
    if (!hint?.reply) return;
    if (!next || (hint.member && next !== hint.member)) hint.reply = false;
    else hint.member = next;
}

async function confirmDraft(returnId) {
    try {
        const result = await auth.consumeLoginReturn({ returnId });
        if (result.loginCompleted === true && result.loginCancelled === false) return 'restored';
        if (result.loginCompleted === false && result.loginCancelled === true) return 'cancelled';
    } catch { /* No confirmed return, no editor state. */ }
    return null;
}

async function restoreDraft(hint, request) {
    const state = await hint.confirmation;
    if (hint !== pendingReturn || request !== latestCommentsRequest || suspended || document.hidden) return;
    const draft = hint.draft;
    pendingReturn = null;
    if (!returnState.validDraft(draft) || actor !== hint.member || profileName !== hint.name
        || state !== (actor ? 'restored' : 'cancelled')) return;
    const editor = field('cmt-content');
    if (editor.value || replyingToId) return;
    const target = draft.parent && comments.find(row => row.id === draft.parent && !row.parent_id && !row.deleted);
    if (draft.parent) {
        originalDraft = draft.original;
        showReply(draft.parent, target);
    }
    editor.value = draft.content;
    editor.setSelectionRange?.(draft.start, draft.end, draft.direction);
    if (state === 'cancelled') notice(t('cancelled'));
    if (missingParent) validationError(t('missing_parent'));
    if (!focusIsIdle() && document.activeElement !== field('cmt-submit') && document.activeElement !== editor) return;
    editor.focus({preventScroll:true});
    const rect = editor.getBoundingClientRect?.();
    if (rect) {
        const top = window.visualViewport?.offsetTop || 0;
        const height = window.visualViewport?.height || window.innerHeight;
        const offset = Math.min(Math.max(top + 8, draft.top), Math.max(top + 8, top + height - rect.height - 8));
        alignComment(editor, offset);
    }
}

async function confirmReplyReturn() {
    try {
        return (await auth.consumeLoginReturn?.())?.loginCompleted === true;
    } catch { return false; }
}

function canRestore(hint, request) {
    if (!hint || hint !== pendingReturn || request !== latestCommentsRequest
        || suspended || document.hidden || document.hasFocus?.() === false) return false;
    if (focusIsIdle() && window.scrollY === hint.scroll) return true;
    pendingReturn = null;
    return false;
}

async function applyReturn(hint, request) {
    if (hint?.draft) return restoreDraft(hint, request);
    if (!canRestore(hint, request)) return;
    const target = comments.find(row => row.id === hint.anchor);
    const item = target && field('comment-' + target.id);
    if (!item || hint.expires <= Date.now()) {
        pendingReturn = null;
        return;
    }
    const appPath = lang === 'ko' ? '/kpopface/' : '/kpopface/' + lang + '/';
    const canReply = () => hint.reply && actor && profileName && actor === hint.member && hint.expires > Date.now()
        && hint.lang === lang && document.documentElement.lang === lang && window.location.pathname === appPath
        && !target.deleted && !target.parent_id;
    let completed = false;
    if (canReply()) {
        // Several list requests can overlap. Only this document's explicit reply
        // consumes a confirmation, and it controls the editor UI only.
        hint.confirmation ??= confirmReplyReturn();
        completed = await hint.confirmation;
        if (!canRestore(hint, request)) return;
    }
    pendingReturn = null;
    if (item.isConnected === false || field('comment-' + target.id) !== item) return;
    if (completed && canReply()) {
        startReply(target.id, hint.offset ?? null);
    } else if (hint.offset !== undefined) {
        const rect = item.getBoundingClientRect();
        // A changed viewport or shorter row can put an old offset entirely out of view.
        const offset = hint.offset >= window.innerHeight || hint.offset + rect.bottom - rect.top <= 0
            ? Math.round(window.innerHeight / 3) : hint.offset;
        alignComment(item, offset);
        item.focus({ preventScroll: true });
    } else {
        item.focus();
    }
}

function cancelRestoration(event) {
    pendingFocus = null;
    if (pendingReturn?.draft && event?.target === field('cmt-retry')) return;
    pendingReturn = null;
}

function notice(text) {
    field('cmt-status').textContent = text;
}

function validationError(message = '') {
    const editor = field('cmt-content');
    field('cmt-error').textContent = message;
    editor.setAttribute('aria-invalid', message ? 'true' : 'false');
    editor.setAttribute('aria-describedby', (replyingToId ? 'reply-indicator ' : '') + 'cmt-error cmt-status');
}

async function loginForComment(editor) {
    loginPending = true;
    controls();
    try {
        await returnState.login(auth, {
            page: currentPage, parent: replyingToId, original: originalDraft, content: editor.value,
            start: editor.selectionStart ?? 0, end: editor.selectionEnd ?? 0,
            direction: editor.selectionDirection || 'none',
            top: Math.round(editor.getBoundingClientRect?.().top ?? 0)
        });
    } catch {
        loginPending = false;
        returnState.take();
        controls();
        notice(t('fail'));
        editor.focus();
    }
}

function resetForm() {
    originalDraft = '';
    replyDrafts.clear();
    cancelReply();
    field('cmt-content').value = '';
}

function controls() {
    const setup = !!actor && !profileName;
    field('cmt-nickname').value = profileName || '';
    field('cmt-nickname').hidden = !profileName;
    field('cmt-login').hidden = !!actor || !!pausedDraft;
    field('cmt-profile-help').hidden = !setup;
    const blocked = !!pausedDraft || suspended || validating || loginPending;
    field('cmt-content').readOnly = blocked;
    field('cmt-submit').disabled = !!posting || blocked || setup || !subscribed;
}

// A profile change is not a change of author. A guest boundary always is.
function setSession(session) {
    const next = memberId(session);
    if (pausedDraft && next === pausedDraft.owner) {
        const editor = field('cmt-content');
        editor.value = pausedDraft.content;
        if (document.activeElement === editor) editor.setSelectionRange?.(pausedDraft.start, pausedDraft.end);
    } else if (pausedDraft || next !== actor) {
        posting = null;
        savedAnchor = null;
        notice('');
        resetForm();
    }
    pausedDraft = null;
    actor = next;
    const name = actor && sessionNickname(session);
    if (actor && !name && pendingReturn) pendingReturn.reply = false;
    if (name !== profileName) profileRevision++;
    profileName = name;
    controls();
}

// Do not wait for a network round trip to revoke buttons or invalidate old promises.
function revoke(session = null, pause = false) {
    epoch++;
    latestCommentsRequest++;
    validating = false;
    // Rechecking a tab invalidates permissions immediately, but cannot cancel
    // a create already sent. Keep its lock until it settles or the owner changes.
    if (!posting?.creating) posting = null;
    keepReading(() => {
        if (pause) {
            // Only the same session can recover the in-memory drafts.
            const editor = field('cmt-content');
            if (!pausedDraft && (actor || editor.value || replyingToId || replyDrafts.size)) pausedDraft = {
                owner:actor, content:editor.value,
                start:editor.selectionStart, end:editor.selectionEnd
            };
            editor.value = '';
            actor = profileName = null;
            controls();
        } else {
            setSession(session);
        }
        if (comments.some(row => row.mine)) {
            comments = comments.map(row => ({ ...row, mine: false }));
            renderComments();
        }
    });
}

function onSession(session) {
    const next = memberId(session);
    if (!subscribed) return;
    if (loginPending && next) {
        loginPending = false;
        returnState.takeDraft?.();
    }
    observeReturnMember(session);
    if (suspended) {
        if (pausedDraft && next !== pausedDraft.owner) {
            pausedDraft = null;
            posting = null;
            savedAnchor = null;
            resetForm();
            notice('');
        }
        return;
    }
    // Logout also ends a pending check or an inactive draft awaiting a retry.
    if (!validating && next === actor && !pausedDraft) {
        if (actor && sessionNickname(session) !== profileName) keepReading(() => setSession(session));
        return;
    }
    revoke(session);
    fetchComments(currentPage, savedAnchor);
}

async function refreshSession() {
    if (suspended) return;
    revoke(null, true);
    const version = epoch;
    let session = null;
    validating = true;
    controls();
    try {
        if (!subscribed) subscribed = typeof auth.subscribe(onSession) === 'function';
        if (subscribed) session = await auth.session();
    } catch { /* Keep public access. */ }
    if (version !== epoch) return;
    validating = false;
    observeReturnMember(session);
    keepReading(() => setSession(session));
    await fetchComments(currentPage, savedAnchor);
}

function suspend(pause) {
    suspended = true;
    revoke(null, pause);
}

async function fetchComments(page = 1, anchor = null) {
    if (suspended) return;
    const request = ++latestCommentsRequest;
    const version = epoch;
    const hint = pendingReturn;
    const args = { page: hint?.page || page };
    if (hint?.anchor || anchor) args.anchor = hint?.anchor || anchor;
    retryPage = args.page;
    try {
        const data = await auth.comment('kpopface', 'list', args);
        if (request !== latestCommentsRequest || version !== epoch) return;
        if (!Number.isSafeInteger(data.page) || data.page < 1 || !Number.isSafeInteger(data.total)
            || data.total < 0 || !Array.isArray(data.comments) || data.comments.some(row => !validId(row.id))) {
            throw Error('Invalid comment response');
        }
        comments = data.comments.map(row => ({...row, mine: !!actor && row.mine === true && !row.deleted}));
        currentPage = data.page;
        keepReading(() => {
            field('comment-count').textContent = data.total;
            renderComments();
            renderPagination(data.total, currentPage);
            if (!pausedDraft) {
                if (!field('cmt-retry').hidden) notice('');
                field('cmt-retry').hidden = true;
                savedAnchor = null;
            }
        });
        await applyReturn(hint, request);
        if (request !== latestCommentsRequest || version !== epoch) return;
        returnState.position(currentPage, null, false);
    } catch {
        if (request !== latestCommentsRequest || version !== epoch) return;
        // Do not expose an unverified draft. A successful session recheck
        // can restore it only for its owner, including the selected parent.
        revoke(null, true);
        keepReading(() => {
            field('cmt-retry').hidden = false;
            controls();
            notice(savedAnchor ? t(savedNotice) + ' ' + t('list_failed') : t('fail'));
        });
    }
}

function renderComments() {
    const list = field('comment-list');
    const roots = comments.filter(c => !c.parent_id);
    if (!roots.length) {
        list.textContent = emptyLabel;
        return;
    }
    const adAnchor = roots.find(c => c.id === String(COMMENT_AD_ANCHOR_ID)) || roots[Math.floor(roots.length / 2)];
    // SQL orders each root immediately before its replies.
    list.innerHTML = comments.map(row => (row === adAnchor ? renderCommentAdSlot() : '')
        + renderSingleComment(row, !!row.parent_id)).join('');
    if (typeof initializeInlineAdSlots === 'function') initializeInlineAdSlots();
}

function owned(id) {
    return actor && comments.find(row => row.id === id && row.mine);
}

async function write(operation, args, success) {
    if (!actor || posting || suspended) return;
    const version = epoch;
    const revision = profileRevision;
    const stale = () => version !== epoch || (operation === 'create' && revision !== profileRevision);
    const request = {creating:false};
    posting = request;
    controls();
    try {
        const session = await auth.session();
        if (stale()) return;
        if (memberId(session) !== actor) {
            onSession(session);
            notice(invite);
            return;
        }
        if (operation === 'create' && sessionNickname(session) !== profileName) {
            onSession(session);
            notice(t('fail'));
            return;
        }
        request.creating = operation === 'create';
        const saved = await auth.comment('kpopface', operation, args);
        request.creating = false;
        if (posting !== request) return;
        if (!validId(saved?.id) || (args.id && saved.id !== args.id)) throw Error('Invalid write response');
        if (operation === 'create') {
            savedAnchor = saved.id;
            savedNotice = success;
            const draft = pausedDraft?.content ?? field('cmt-content').value;
            if (replyingToId === args.parent_id && draft.trim() === args.content) {
                const remaining = replyingToId ? originalDraft : '';
                if (pausedDraft) pausedDraft.content = remaining;
                cancelReply();
                field('cmt-content').value = pausedDraft ? '' : remaining;
                request.focusSaved = true;
            }
            // A hidden or revalidating tab will read by saved ID on resume.
            if (!actor) return;
        }
        notice(t(success));
        await fetchComments(currentPage, saved.id);
        if (request.focusSaved && posting === request && !stale() && !document.hidden
            && (focusIsIdle() || document.activeElement === field('cmt-submit'))
            && comments.some(row => row.id === saved.id)) field('comment-' + saved.id)?.focus();
    } catch {
        if (posting !== request) return;
        request.creating = false;
        if (operation === 'create') {
            // A rejected name can signal a concurrent profile update. Recheck,
            // but never retry a write or transfer the draft to another member.
            if (!stale()) await refreshSession();
            if (field('cmt-retry').hidden) notice(t('fail'));
            return;
        }
        revoke();
        notice(t('fail'));
        field('cmt-retry').hidden = false;
    } finally {
        if (posting === request) {
            posting = null;
            controls();
        }
    }
}

function postComment() {
    if (suspended || validating || loginPending || posting || pausedDraft || !subscribed) return;
    const editor = field('cmt-content');
    const content = editor.value.trim();
    if (missingParent || !content || editor.value.length > 500) {
        notice('');
        const key = missingParent ? 'missing_parent' : content ? 'comment_too_long'
            : replyingToId ? 'reply_empty' : 'content_empty';
        validationError(t(key));
        return editor.focus();
    }
    validationError();
    if (!actor) return loginForComment(editor);
    if (!profileName) return field('cmt-profile-help').focus();
    notice('');
    return write('create', { nickname:profileName, content, parent_id: replyingToId },
        replyingToId ? 'reply_success' : 'post_success');
}

function handleEdit(id) {
    const row = owned(id);
    if (!row) return;
    const content = window.prompt(t('edit_prompt'), row.content)?.trim();
    if (!content || content === row.content) return;
    if (content.length > 500) return notice(t('comment_too_long'));
    return write('update', { id, content }, 'update_success');
}

function handleDelete(id) {
    if (owned(id) && window.confirm(confirmDelete)) return write('delete', { id }, 'delete_success');
}

function loadInitialData() {
    if (!field('comment-list')) return;
    takeReturn();
    document.addEventListener('focusin', cancelRestoration);
    document.addEventListener('pointerdown', cancelRestoration);
    field('cmt-profile-help').textContent = t('nickname_empty');
    field('cmt-login').textContent = invite;
    field('cmt-retry').textContent = retryLabel;
    const editor = field('cmt-content');
    placeholder = editor.placeholder;
    editor.addEventListener('input', () => {
        cancelRestoration();
        if (field('cmt-retry').hidden) notice('');
        if (!missingParent && editor.value.trim() && editor.value.length <= 500) validationError();
    });
    field('cmt-retry').addEventListener('click', () => {
        currentPage = retryPage;
        refreshSession();
    });
    window.addEventListener('pagehide', () => {
        cancelRestoration();
        loginPending = false;
        pausedDraft = null;
        posting = null;
        savedAnchor = null;
        resetForm();
        notice('');
        suspend(false);
    });
    window.addEventListener('pageshow', event => {
        if (event.persisted || suspended) {
            suspended = false;
            takeReturn();
            refreshSession();
        }
    });
    window.addEventListener('focus', refreshSession);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) suspend(true);
        else {
            suspended = false;
            refreshSession();
        }
    });
    refreshSession();
}

function renderSingleComment(comment, isReply = false) {
    const commentId = comment.id;
    if (!validId(commentId)) return '';

    const itemClass = isReply ? 'comment-item comment-reply' : 'comment-item';

    if (comment.deleted || (comment.nickname === '' && comment.content === '')) {
        return `<div class="${itemClass}" tabindex="-1" id="comment-${commentId}">
            <div class="cmt-body"><div class="cmt-text">${escapeHtml(t('deleted_comment'))}</div></div>
        </div>`;
    }

    const dateObj = new Date(comment.created_at);
    const dateStr = `${dateObj.getFullYear()}.${String(dateObj.getMonth() + 1).padStart(2, '0')}.${String(dateObj.getDate()).padStart(2, '0')}`;

    let faceBadge = '';
    if (comment.face_type && comment.face_type !== 'unknown') {
        const faceType = comment.face_type;
        let className = 'badge-unknown';
        if (['SM', 'JYP', 'YG'].includes(faceType)) {
            className = `badge-${faceType.toLowerCase()}`;
        }
        faceBadge = `<span class="face-badge ${className}">${escapeHtml(faceType)} Style</span>`;
    }

    const replyBtn = !isReply ? `
        <button type="button" class="btn-reply" aria-label="${escapeHtml(t('reply_to', {nickname:comment.nickname}))}" onclick="startReply('${commentId}')">
            <i class="fa-solid fa-reply"></i> ${t('reply')}
        </button>` : '';

    return `
    <div class="${itemClass}" tabindex="-1" id="comment-${commentId}">
        <div class="cmt-top">
            <div class="cmt-info">
                <span class="cmt-user">${escapeHtml(comment.nickname)}</span>
                ${faceBadge}
            </div>
            <div class="cmt-right-group">
                <span class="cmt-date">${dateStr}</span>
                ${comment.mine ? `<div class="more-menu-container">
                    <button type="button" class="btn-more" onclick="toggleMenu('${commentId}', event)"
                        aria-label="${escapeHtml(t('comment_options'))}" aria-controls="menu-${commentId}" aria-expanded="false">
                        <i class="fa-solid fa-ellipsis-vertical"></i>
                    </button>
                    <div id="menu-${commentId}" class="more-dropdown">
                        <button type="button" onclick="handleEdit('${commentId}')">
                            <i class="fa-solid fa-pen"></i> ${editLabel}
                        </button>
                        <button type="button" onclick="handleDelete('${commentId}')">
                            <i class="fa-solid fa-trash"></i> ${deleteLabel}
                        </button>
                    </div>
                </div>` : ''}
            </div>
        </div>
        <div class="cmt-body">
            <div class="cmt-text">${escapeHtml(comment.content)}</div>
            ${replyBtn}
        </div>
    </div>`;
}

function startReply(parentId, returnOffset) {
    if (suspended || validating || pausedDraft || loginPending || posting) return;
    const parent = comments.find(row => row.id === parentId && !row.parent_id && !row.deleted);
    if (!parent) return;
    if (actor && !profileName) return field('cmt-profile-help').focus();
    const editor = field('cmt-content');
    if (parentId !== replyingToId) {
        if (replyingToId) rememberReply();
        else originalDraft = editor.value;
        editor.value = replyDrafts.get(parentId) || '';
        replyDrafts.delete(parentId);
    }
    notice('');
    showReply(parentId, parent);
    if (returnOffset === undefined) editor.focus();
    else focusReturnedReply(editor, field('reply-indicator'), field('comment-' + parentId), returnOffset);
}

function rememberReply() {
    const content = field('cmt-content').value;
    if (content) replyDrafts.set(replyingToId, content);
}

function showReply(parentId, parent) {
    returnState.position(currentPage, null, false);
    replyingToId = parentId;
    missingParent = !parent;
    const editor = field('cmt-content');
    editor.placeholder = t('reply_placeholder');
    editor.setAttribute('aria-label', editor.placeholder);
    validationError();
    // 답글 표시 UI 업데이트
    const replyIndicator = document.getElementById('reply-indicator');
    if (replyIndicator) {
        const replyText = document.createElement('span');
        replyText.textContent = parent ? t('reply_to', {nickname:parent.nickname}) : t('missing_parent');

        const cancelButton = document.createElement('button');
        cancelButton.type = 'button';
        cancelButton.className = 'btn-cancel-reply';
        cancelButton.addEventListener('click', () => cancelReply(true));

        cancelButton.textContent = t('cancel_reply');

        replyIndicator.replaceChildren(replyText, cancelButton);
        replyIndicator.style.display = 'flex';
    }
}

function focusReturnedReply(editor, indicator, parent, preferredTop) {
    editor.focus({ preventScroll: true });
    const input = editor.getBoundingClientRect?.();
    if (!input?.height || document.activeElement !== editor) return;
    const viewport = window.visualViewport;
    const top = viewport?.offsetTop ?? 0;
    const height = viewport?.height || window.innerHeight;
    const row = parent.getBoundingClientRect();
    const label = indicator.getBoundingClientRect();
    const form = field('cmt-form').getBoundingClientRect();
    const style = window.getComputedStyle(editor);
    const ring = (parseFloat(style.outlineWidth) || 0) + (parseFloat(style.outlineOffset) || 0);

    // Fit the form and parent together when possible. For long threads keep
    // the target label, cancel button and full editor ahead of the parent body.
    const first = row.bottom - form.top <= height ? form.top : label.top;
    const start = Math.min(input.top - ring, Math.max(first, input.bottom + ring - height));
    const end = Math.min(row.bottom, start + height);
    const wanted = row.top - (preferredTop ?? top + height / 2);
    const delta = Math.min(start - top, Math.max(end - top - height, wanted));
    if (Math.abs(delta) > 0.5) window.scrollBy({ top: delta, behavior: 'instant' });
}

/**
 * 답글 취소
 */
function cancelReply(restoreFocus = false) {
    if (restoreFocus && (pausedDraft || suspended || loginPending || posting)) return;
    if (restoreFocus && replyingToId) {
        rememberReply();
        notice('');
    }
    const parentId = replyingToId;
    replyingToId = null;
    missingParent = false;
    returnState.position(currentPage, null, false);
    const editor = field('cmt-content');
    if (parentId) editor.value = originalDraft;
    originalDraft = '';
    editor.placeholder = placeholder;
    editor.setAttribute('aria-label', placeholder);
    validationError();

    const replyIndicator = document.getElementById('reply-indicator');
    if (replyIndicator) {
        replyIndicator.innerHTML = '';
        replyIndicator.style.display = 'none';
    }
    if (restoreFocus && parentId !== null) {
        const replyButton = document.getElementById(`comment-${parentId}`)?.querySelector('.btn-reply');
        (replyButton || document.getElementById('cmt-content'))?.focus();
    }
}

function escapeHtml(text) {
    if (text === null || text === undefined) return '';
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function closeCommentMenu(menu, restoreFocus = false) {
    menu.classList.remove('show');
    const button = menu.parentElement.querySelector('.btn-more');
    button?.setAttribute('aria-expanded', 'false');
    if (restoreFocus) button?.focus();
}

function toggleMenu(id, event) {
    event.stopPropagation();
    const menu = document.getElementById(`menu-${id}`);
    if (!menu) return;

    const wasOpen = menu.classList.contains('show');
    document.querySelectorAll('.more-dropdown.show').forEach(openMenu => closeCommentMenu(openMenu));
    if (!wasOpen) {
        menu.classList.add('show');
        event.currentTarget.setAttribute('aria-expanded', 'true');
    }
}

document.addEventListener('click', (event) => {
    if (!event.target.closest('.more-menu-container')) {
        document.querySelectorAll('.more-dropdown.show').forEach(menu => closeCommentMenu(menu));
    }
});

document.addEventListener('keydown', (event) => {
    cancelRestoration(event);
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    const menu = document.querySelector('.more-dropdown.show');
    if (menu) {
        event.preventDefault();
        closeCommentMenu(menu, true);
    }
});

window.toggleMenu = toggleMenu;
window.postComment = postComment;
window.fetchComments = fetchComments;
window.handleEdit = handleEdit;
window.handleDelete = handleDelete;
window.startReply = startReply;
window.cancelReply = cancelReply;

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', loadInitialData);
else loadInitialData();
}());
