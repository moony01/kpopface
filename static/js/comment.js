/**
 * =========================================================================================
 *  Supabase 클라이언트 설정
 *  - 정적 사이트(Jekyll) 환경에서 .env 사용이 제한되므로, Anon Key를 직접 사용합니다.
 * =========================================================================================
 */
const SUPABASE_URL = "https://eevckvdicfhqxywixznt.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVldmNrdmRpY2ZocXh5d2l4em50Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjY4NjQwMjQsImV4cCI6MjA4MjQ0MDAyNH0.idh6w8dJ-8Rjdh9aB3DuaYofnO78fNBPuSOG8QoqKqM";

let supabaseClient = null;

function getSupabase() {
    if (supabaseClient) return supabaseClient;
    
    if (window.supabase) {
        try {
            supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
            console.log('✅ Supabase 클라이언트 초기화 완료');
        } catch (e) {
            console.error('❌ Supabase 클라이언트 초기화 실패:', e);
        }
    } else {
        console.warn('⚠️ window.supabase를 찾을 수 없습니다. CDN 스크립트를 확인하세요.');
    }
    return supabaseClient;
}

const commentListElement = null;
const commentCountElement = null;

// 대댓글 관련 전역 변수
let replyingToId = null;       // 현재 답글 대상 댓글 ID
let replyingToNickname = null; // 현재 답글 대상 닉네임


// 다국어 메시지 사전
const MESSAGES = {
    ko: {
        comment_empty: "내용을 입력해주세요.",
        nickname_empty: "닉네임을 입력해주세요.",
        content_empty: "댓글 내용을 입력해주세요.",
        comment_too_long: "댓글은 500자 이내로 작성해주세요.",
        password_prompt: "비밀번호를 입력하세요:",
        edit_prompt: "수정할 내용을 입력해주세요:",
        password_empty: "비밀번호를 입력해주세요.",
        password_wrong: "비밀번호가 일치하지 않습니다.",
        delete_success: "댓글이 삭제되었습니다.",
        deleted_comment: "삭제된 댓글입니다.",
        update_success: "댓글이 수정되었습니다.",
        post_success: "댓글이 등록되었습니다!",
        fail: "오류가 발생했습니다.",
        reply: "답글",
        reply_to: "{nickname}님에게 답글",
        cancel_reply: "취소",
        comment_options: "댓글 옵션 더보기",
        previous_page: "이전 페이지",
        next_page: "다음 페이지",
        page_number: "{page}페이지"
    },
    en: {
        comment_empty: "Please enter content.",
        nickname_empty: "Please enter nickname.",
        content_empty: "Please enter comment content.",
        comment_too_long: "Comment must be within 500 characters.",
        password_prompt: "Enter password:",
        edit_prompt: "Enter new content:",
        password_empty: "Please enter password.",
        password_wrong: "Incorrect password.",
        delete_success: "Comment deleted.",
        deleted_comment: "This comment was deleted.",
        update_success: "Comment updated.",
        post_success: "Comment posted!",
        fail: "An error occurred.",
        reply: "Reply",
        reply_to: "Reply to {nickname}",
        cancel_reply: "Cancel",
        comment_options: "Comment options",
        previous_page: "Previous page",
        next_page: "Next page",
        page_number: "Page {page}"
    },
    ja: {
        comment_empty: "内容を入力してください。",
        nickname_empty: "ニックネームを入力してください。",
        content_empty: "コメント内容を入力してください。",
        comment_too_long: "コメントは500文字以内で入力してください。",
        password_prompt: "パスワードを入力してください：",
        edit_prompt: "修正する内容を入力してください：",
        password_empty: "パスワードを入力してください。",
        password_wrong: "パスワードが一致しません。",
        delete_success: "コメントが削除されました。",
        deleted_comment: "削除されたコメントです。",
        update_success: "コメントが修正されました。",
        post_success: "コメントが登録されました！",
        fail: "エラーが発生しました。",
        reply: "返信",
        reply_to: "{nickname}さんに返信",
        cancel_reply: "キャンセル",
        comment_options: "コメントのオプション",
        previous_page: "前のページ",
        next_page: "次のページ",
        page_number: "{page}ページ"
    },
    zh: {
        comment_empty: "请输入内容。",
        nickname_empty: "请输入昵称。",
        content_empty: "请输入评论内容。",
        comment_too_long: "评论请控制在500字以内。",
        password_prompt: "请输入密码：",
        edit_prompt: "请输入修改内容：",
        password_empty: "请输入密码。",
        password_wrong: "密码不正确。",
        delete_success: "评论已删除。",
        deleted_comment: "该评论已删除。",
        update_success: "评论已修改。",
        post_success: "评论已发布！",
        fail: "发生错误。",
        reply: "回复",
        reply_to: "回复 {nickname}",
        cancel_reply: "取消",
        comment_options: "评论选项",
        previous_page: "上一页",
        next_page: "下一页",
        page_number: "第 {page} 页"
    },
    es: {
        comment_empty: "Por favor ingresa contenido.",
        nickname_empty: "Por favor ingresa apodo.",
        content_empty: "Por favor ingresa contenido.",
        comment_too_long: "Máx 500 caracteres.",
        password_prompt: "Ingresa la contraseña:",
        edit_prompt: "Ingresa nuevo contenido:",
        password_empty: "Ingresa la contraseña.",
        password_wrong: "Contraseña incorrecta.",
        delete_success: "Eliminado.",
        deleted_comment: "Este comentario fue eliminado.",
        update_success: "Actualizado.",
        post_success: "¡Publicado!",
        fail: "Error.",
        reply: "Responder",
        reply_to: "Responder a {nickname}",
        cancel_reply: "Cancelar",
        comment_options: "Opciones del comentario",
        previous_page: "Página anterior",
        next_page: "Página siguiente",
        page_number: "Página {page}"
    },
    fr: {
        comment_empty: "Entrez du contenu.",
        nickname_empty: "Entrez un pseudo.",
        content_empty: "Entrez un commentaire.",
        comment_too_long: "Max 500 caractères.",
        password_prompt: "Mot de passe :",
        edit_prompt: "Nouveau contenu :",
        password_empty: "Entrez le mot de passe.",
        password_wrong: "Mot de passe incorrect.",
        delete_success: "Supprimé.",
        deleted_comment: "Ce commentaire a été supprimé.",
        update_success: "Mis à jour.",
        post_success: "Publié !",
        fail: "Erreur.",
        reply: "Répondre",
        reply_to: "Répondre à {nickname}",
        cancel_reply: "Annuler",
        comment_options: "Options du commentaire",
        previous_page: "Page précédente",
        next_page: "Page suivante",
        page_number: "Page {page}"
    },
    de: {
        comment_empty: "Inhalt eingeben.",
        nickname_empty: "Nickname eingeben.",
        content_empty: "Kommentar eingeben.",
        comment_too_long: "Max 500 Zeichen.",
        password_prompt: "Passwort:",
        edit_prompt: "Neuer Inhalt:",
        password_empty: "Passwort eingeben.",
        password_wrong: "Falsches Passwort.",
        delete_success: "Gelöscht.",
        deleted_comment: "Dieser Kommentar wurde gelöscht.",
        update_success: "Aktualisiert.",
        post_success: "Veröffentlicht!",
        fail: "Fehler.",
        reply: "Antworten",
        reply_to: "Antwort an {nickname}",
        cancel_reply: "Abbrechen",
        comment_options: "Kommentaroptionen",
        previous_page: "Vorherige Seite",
        next_page: "Nächste Seite",
        page_number: "Seite {page}"
    },
    id: {
        comment_empty: "Masukkan konten.",
        nickname_empty: "Masukkan nama panggilan.",
        content_empty: "Masukkan komentar.",
        comment_too_long: "Maks 500 karakter.",
        password_prompt: "Kata sandi:",
        edit_prompt: "Konten baru:",
        password_empty: "Masukkan kata sandi.",
        password_wrong: "Kata sandi salah.",
        delete_success: "Dihapus.",
        deleted_comment: "Komentar ini telah dihapus.",
        update_success: "Diperbarui.",
        post_success: "Terposting!",
        fail: "Kesalahan.",
        reply: "Balas",
        reply_to: "Balas {nickname}",
        cancel_reply: "Batal",
        comment_options: "Opsi komentar",
        previous_page: "Halaman sebelumnya",
        next_page: "Halaman berikutnya",
        page_number: "Halaman {page}"
    },
    vi: {
        comment_empty: "Nhập nội dung.",
        nickname_empty: "Nhập biệt danh.",
        content_empty: "Nhập bình luận.",
        comment_too_long: "Tối đa 500 ký tự.",
        password_prompt: "Mật khẩu:",
        edit_prompt: "Nội dung mới:",
        password_empty: "Nhập mật khẩu.",
        password_wrong: "Sai mật khẩu.",
        delete_success: "Đã xóa.",
        deleted_comment: "Bình luận này đã bị xóa.",
        update_success: "Đã cập nhật.",
        post_success: "Đã đăng!",
        fail: "Lỗi.",
        reply: "Trả lời",
        reply_to: "Trả lời {nickname}",
        cancel_reply: "Hủy",
        comment_options: "Tùy chọn bình luận",
        previous_page: "Trang trước",
        next_page: "Trang sau",
        page_number: "Trang {page}"
    },
    // Fallback for others (simple English map)
    pl: { comment_empty: "Wpisz treść.", nickname_empty: "Wpisz nick.", content_empty: "Wpisz komentarz.", comment_too_long: "Maks 500 znaków.", password_prompt: "Hasło:", edit_prompt: "Nowa treść:", password_empty: "Podaj hasło.", password_wrong: "Złe hasło.", delete_success: "Usunięto.", deleted_comment: "Ten komentarz został usunięty.", update_success: "Zaktualizowano.", post_success: "Opublikowano!", fail: "Błąd.", reply: "Odpowiedz", reply_to: "Odpowiedź do {nickname}", cancel_reply: "Anuluj", comment_options: "Opcje komentarza", previous_page: "Poprzednia strona", next_page: "Następna strona", page_number: "Strona {page}" },
    nl: { comment_empty: "Inhoud invullen.", nickname_empty: "Naam invullen.", content_empty: "Reactie invullen.", comment_too_long: "Max 500 tekens.", password_prompt: "Wachtwoord:", edit_prompt: "Nieuwe inhoud:", password_empty: "Wachtwoord invullen.", password_wrong: "Fout wachtwoord.", delete_success: "Verwijderd.", deleted_comment: "Deze reactie is verwijderd.", update_success: "Aangepast.", post_success: "Geplaatst!", fail: "Fout.", reply: "Reageren", reply_to: "Reageren op {nickname}", cancel_reply: "Annuleren", comment_options: "Reactieopties", previous_page: "Vorige pagina", next_page: "Volgende pagina", page_number: "Pagina {page}" },
    pt: { comment_empty: "Insira conteúdo.", nickname_empty: "Insira apelido.", content_empty: "Insira comentário.", comment_too_long: "Máx 500 caracteres.", password_prompt: "Senha:", edit_prompt: "Novo conteúdo:", password_empty: "Insira a senha.", password_wrong: "Senha incorreta.", delete_success: "Removido.", deleted_comment: "Este comentário foi removido.", update_success: "Atualizado.", post_success: "Publicado!", fail: "Erro.", reply: "Responder", reply_to: "Responder a {nickname}", cancel_reply: "Cancelar", comment_options: "Opções do comentário", previous_page: "Página anterior", next_page: "Página seguinte", page_number: "Página {page}" },
    ru: { comment_empty: "Введите текст.", nickname_empty: "Введите ник.", content_empty: "Введите комментарий.", comment_too_long: "Макс 500.", password_prompt: "Пароль:", edit_prompt: "Новый текст:", password_empty: "Введите пароль.", password_wrong: "Неверный пароль.", delete_success: "Удалено.", deleted_comment: "Этот комментарий удалён.", update_success: "Обновлено.", post_success: "Опубликовано!", fail: "Ошибка.", reply: "Ответить", reply_to: "Ответ {nickname}", cancel_reply: "Отмена", comment_options: "Действия с комментарием", previous_page: "Предыдущая страница", next_page: "Следующая страница", page_number: "Страница {page}" },
    tr: { comment_empty: "İçerik girin.", nickname_empty: "Takma ad girin.", content_empty: "Yorum girin.", comment_too_long: "Maks 500.", password_prompt: "Şifre:", edit_prompt: "Yeni içerik:", password_empty: "Şifre girin.", password_wrong: "Yanlış şifre.", delete_success: "Silindi.", deleted_comment: "Bu yorum silindi.", update_success: "Güncellendi.", post_success: "Yayınlandı!", fail: "Hata.", reply: "Yanıtla", reply_to: "{nickname} kişisine yanıt", cancel_reply: "İptal", comment_options: "Yorum seçenekleri", previous_page: "Önceki sayfa", next_page: "Sonraki sayfa", page_number: "Sayfa {page}" },
    uk: { comment_empty: "Введіть текст.", nickname_empty: "Введіть нік.", content_empty: "Введіть коментар.", comment_too_long: "Макс 500.", password_prompt: "Пароль:", edit_prompt: "Новий текст:", password_empty: "Введіть пароль.", password_wrong: "Невірний пароль.", delete_success: "Видалено.", deleted_comment: "Цей коментар видалено.", update_success: "Оновлено.", post_success: "Опубліковано!", fail: "Помилка.", reply: "Відповісти", reply_to: "Відповідь для {nickname}", cancel_reply: "Скасувати", comment_options: "Дії з коментарем", previous_page: "Попередня сторінка", next_page: "Наступна сторінка", page_number: "Сторінка {page}" }
};

// 현재 언어 감지 및 메시지 반환 함수
function t(key, params = {}) {
    let lang = document.documentElement.lang || 'en';
    if (!MESSAGES[lang]) lang = 'en';
    let msg = MESSAGES[lang][key] || MESSAGES['en'][key];
    Object.keys(params).forEach(param => {
        msg = msg.replace(`{${param}}`, params[param]);
    });
    return msg;
}

/**
 * [Async] 댓글 목록 불러오기
 * - 비밀번호 제외하고 조회
 */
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

/**
 * [Async] 댓글 목록 조회
 * - created_at 내림차순 정렬
 * - 페이징 적용 (10개씩)
 */
async function fetchComments(page = 1) {
    
    // [UI TEST] 더미 데이터 모드
    // 테스트 시 아래 주석을 풀고 return을 활성화하세요.
    /*
    const DUMMY_DATA = [
        { id: 101, nickname: '블랙핑크짱', content: '제 얼굴이 YG상이라니 너무 기뻐요! ㅋㅋㅋ 완전 신기방기\n블랙핑크 제니 느낌 있나요?', created_at: new Date().toISOString(), face_type: 'YG' },
        { id: 102, nickname: 'JYP수장', content: '공기반 소리반 느낌 아시죠? JYP 스타일 확실하네요.\n테스트 결과가 아주 흥미롭습니다.', created_at: new Date(Date.now() - 86400000).toISOString(), face_type: 'JYP' },
        { id: 103, nickname: '광야로걸어', content: '에스파 윈터 닮았다고 나왔어요!! 대박.. \n근데 진짜 닮았나? 주변에 물어봐야겠어요 ㅎㅎ', created_at: new Date(Date.now() - 172800000).toISOString(), face_type: 'SM' },
        { id: 104, nickname: '트와이스조아', content: 'JYP상이라니.. 꿈인가 생시인가 ㅠㅠ \n너무 좋아요! 사이트 디자인도 예쁘네요.', created_at: new Date(Date.now() - 259200000).toISOString(), face_type: 'JYP' },
        { id: 105, nickname: '지나가던행인', content: '그냥 재미로 해봤는데 은근 정확한듯? 근데 버튼 UI 클릭하면 메뉴 나오는거 맞죠?', created_at: new Date(Date.now() - 345600000).toISOString(), face_type: 'unknown' },
        { id: 106, nickname: '테스트유저6', content: '페이징 테스트용 데이터입니다. 6', created_at: new Date().toISOString(), face_type: 'SM' },
        { id: 107, nickname: '테스트유저7', content: '페이징 테스트용 데이터입니다. 7', created_at: new Date().toISOString(), face_type: 'YG' },
        { id: 108, nickname: '테스트유저8', content: '페이징 테스트용 데이터입니다. 8', created_at: new Date().toISOString(), face_type: 'JYP' },
        { id: 109, nickname: '테스트유저9', content: '페이징 테스트용 데이터입니다. 9', created_at: new Date().toISOString(), face_type: 'SM' },
        { id: 110, nickname: '테스트유저10', content: '페이징 테스트용 데이터입니다. 10', created_at: new Date().toISOString(), face_type: 'etc' },
        { id: 111, nickname: '테스트유저11', content: '다음 페이지 데이터 확인용 11', created_at: new Date().toISOString(), face_type: 'SM' }
    ];

    console.log('🧪 [테스트 모드] 더미 데이터 렌더링');
    const start = (page - 1) * ITEMS_PER_PAGE;
    const end = start + ITEMS_PER_PAGE;
    const pagedDummy = DUMMY_DATA.slice(start, end);
    
    renderComments(pagedDummy);
    renderPagination(DUMMY_DATA.length, page);
    return; 
    */

    getSupabase();
    const listEl = document.getElementById('comment-list');
    if (!supabaseClient || !listEl) return;

    const request = ++latestCommentsRequest;
    try {
        const from = (page - 1) * ITEMS_PER_PAGE;
        const to = from + ITEMS_PER_PAGE - 1;

        const { data, error, count } = await supabaseClient
            .from('kft_comments')
            .select('id, created_at, nickname, content, face_type, parent_id', { count: 'exact' })
            .is('parent_id', null)  // 원댓글만 페이징 대상
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .range(from, to);

        if (error) throw error;
        if (request !== latestCommentsRequest) return;
        await renderComments(data, request);
        if (request !== latestCommentsRequest) return;

        currentPage = page;
        // 전체 댓글 수 업데이트
        const countEl = document.getElementById('comment-count');
        if (countEl) countEl.innerText = count || 0;

        renderPagination(count, page);
        
    } catch (err) {
        console.error('❌ 댓글 불러오기 실패:', err);
    }
}

/**
 * 페이징 UI 렌더링
 */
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

async function renderComments(comments, request) {
    const listEl = document.getElementById('comment-list');

    if (!comments || comments.length === 0) {
        if(listEl) {
            listEl.innerHTML = `
                <div class="empty-state">
                    <span class="empty-icon">💬</span>
                    <p>아직 댓글이 없습니다.<br>가장 먼저 <strong>분석 결과</strong>를 공유해보세요!</p>
                </div>`;
        }
        return;
    }

    // 원댓글 ID 목록
    const parentIds = comments
        .map(c => Number(c.id))
        .filter(id => Number.isSafeInteger(id) && id > 0);

    // 대댓글 조회
    let replies = [];
    if (parentIds.length > 0) {
        const { data: replyData } = await supabaseClient
            .from('kft_comments')
            .select('id, created_at, nickname, content, face_type, parent_id')
            .in('parent_id', parentIds)
            .order('created_at', { ascending: true })
            .order('id', { ascending: true });
        replies = replyData || [];
    }

    if (request !== latestCommentsRequest) return;

    // 대댓글을 parent_id별로 그룹화
    const repliesByParent = {};
    replies.forEach(reply => {
        if (!repliesByParent[reply.parent_id]) {
            repliesByParent[reply.parent_id] = [];
        }
        repliesByParent[reply.parent_id].push(reply);
    });

    const anchorIndex = comments.findIndex(comment => Number(comment.id) === COMMENT_AD_ANCHOR_ID);
    const adInsertIndex = anchorIndex >= 0 ? anchorIndex : Math.floor(comments.length / 2);
    const html = comments.map((comment, index) => {
        const commentReplies = repliesByParent[comment.id] || [];
        const commentHtml = renderSingleComment(comment, false) + renderReplies(commentReplies);
        return (index === adInsertIndex ? renderCommentAdSlot() : '') + commentHtml;
    }).join('');

    if(listEl) {
        listEl.innerHTML = html;
        if (typeof initializeInlineAdSlots === 'function') initializeInlineAdSlots();
    }
}

/**
 * 단일 댓글 렌더링
 */
function renderSingleComment(comment, isReply = false) {
    const commentId = Number(comment.id);
    if (!Number.isSafeInteger(commentId) || commentId < 1) return '';

    const itemClass = isReply ? 'comment-item comment-reply' : 'comment-item';

    if (comment.nickname === '' && comment.content === '') {
        return `<div class="${itemClass}" id="comment-${commentId}">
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
        <button type="button" class="btn-reply" onclick="startReply(${commentId}, ${escapeForOnclick(comment.nickname)})">
            <i class="fa-solid fa-reply"></i> ${t('reply')}
        </button>` : '';

    return `
    <div class="${itemClass}" id="comment-${commentId}">
        <div class="cmt-top">
            <div class="cmt-info">
                <span class="cmt-user">${escapeHtml(comment.nickname)}</span>
                ${faceBadge}
            </div>
            <div class="cmt-right-group">
                <span class="cmt-date">${dateStr}</span>
                <div class="more-menu-container">
                    <button type="button" class="btn-more" onclick="toggleMenu(${commentId}, event)"
                        aria-label="${escapeHtml(t('comment_options'))}" aria-controls="menu-${commentId}" aria-expanded="false">
                        <i class="fa-solid fa-ellipsis-vertical"></i>
                    </button>
                    <div id="menu-${commentId}" class="more-dropdown">
                        <button onclick="handleEdit(${commentId}, ${escapeForOnclick(comment.content)})">
                            <i class="fa-solid fa-pen"></i> 수정
                        </button>
                        <button onclick="handleDelete(${commentId})">
                            <i class="fa-solid fa-trash"></i> 삭제
                        </button>
                    </div>
                </div>
            </div>
        </div>
        <div class="cmt-body">
            <div class="cmt-text">${escapeHtml(comment.content)}</div>
            ${replyBtn}
        </div>
    </div>`;
}

/**
 * 대댓글 목록 렌더링
 */
function renderReplies(replies) {
    if (!replies || replies.length === 0) return '';
    return replies.map(reply => renderSingleComment(reply, true)).join('');
}

/**
 * 답글 작성 시작
 */
function startReply(parentId, nickname) {
    replyingToId = parentId;
    replyingToNickname = nickname;

    // 답글 표시 UI 업데이트
    const replyIndicator = document.getElementById('reply-indicator');
    if (replyIndicator) {
        const replyText = document.createElement('span');
        replyText.textContent = t('reply_to', {nickname: nickname});

        const cancelButton = document.createElement('button');
        cancelButton.type = 'button';
        cancelButton.className = 'btn-cancel-reply';
        cancelButton.addEventListener('click', () => cancelReply(true));

        const icon = document.createElement('i');
        icon.className = 'fa-solid fa-xmark';
        cancelButton.appendChild(icon);
        cancelButton.appendChild(document.createTextNode(' ' + t('cancel_reply')));

        replyIndicator.replaceChildren(replyText, cancelButton);
        replyIndicator.style.display = 'flex';
    }

    // 입력창으로 포커스
    const contentEl = document.getElementById('cmt-content');
    if (contentEl) contentEl.focus();
}

/**
 * 답글 취소
 */
function cancelReply(restoreFocus = false) {
    const parentId = replyingToId;
    replyingToId = null;
    replyingToNickname = null;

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

/**
 * [Async] 댓글 삭제
 * - 사용자에게 비밀번호 입력 요구 -> RPC 'delete_comment' 호출
 */
async function handleDelete(id) {
    const password = prompt(t('password_prompt'));
    if (!password) return;

    getSupabase();
    if (!supabaseClient) return;

    try {
        const { data: success, error } = await supabaseClient.rpc('delete_comment', { 
            row_id: id, 
            password_input: password 
        });

        if (error) throw error;

        if (success) {
            alert(t('delete_success'));
            fetchComments();
        } else {
            alert(t('password_wrong'));
        }
    } catch {
        alert(t('fail'));
    }
}

/**
 * [Async] 댓글 수정
 * - 비밀번호 및 새 내용 입력 요구 -> RPC 'update_comment' 호출
 */
async function handleEdit(id, oldContent) {
    const password = prompt(t('password_prompt'));
    if (!password) return;

    const newContent = prompt(t('edit_prompt'), oldContent);
    if (newContent === null) return;
    if (newContent.trim() === "") {
        alert(t('comment_empty'));
        return;
    }

    getSupabase();
    if (!supabaseClient) return;

    try {
        const { data: success, error } = await supabaseClient.rpc('update_comment', {
            row_id: id,
            password_input: password,
            new_content: newContent.trim()
        });

        if (error) throw error;

        if (success) {
            alert(t('update_success'));
            fetchComments();
        } else {
            alert(t('password_wrong'));
        }
    } catch {
        alert(t('fail'));
    }
}

/**
 * [Async] 댓글 작성
 */
async function postComment() {
    getSupabase();
    if (!supabaseClient) {
        alert(t('fail'));
        return;
    }

    const requestedFaceType = document.getElementById('cmt-facetype').value;
    const facetype = ['SM', 'JYP', 'YG'].includes(requestedFaceType) ? requestedFaceType : 'unknown';
    const nickname = document.getElementById('cmt-nickname').value.trim();
    const password = document.getElementById('cmt-password').value.trim();
    const content = document.getElementById('cmt-content').value.trim();

    if (!nickname) {
        alert(t('nickname_empty'));
        document.getElementById('cmt-nickname').focus();
        return;
    }
    if (nickname.length > 50) {
        alert(t('nickname_empty'));
        document.getElementById('cmt-nickname').focus();
        return;
    }
    if (!password) {
        alert(t('password_empty'));
        document.getElementById('cmt-password').focus();
        return;
    }
    if (!content) {
        alert(t('content_empty'));
        document.getElementById('cmt-content').focus();
        return;
    }
    
    // 500자 제한 유효성 체크
    if (content.length > 500) {
        alert(t('comment_too_long'));
        document.getElementById('cmt-content').focus();
        return;
    }

    try {
        const insertPayload = {
            nickname: nickname,
            password: password,
            content: content,
            face_type: facetype,
            parent_id: replyingToId  // 대댓글인 경우 parent_id 설정
        };

        const { error } = await supabaseClient
            .from('kft_comments')
            .insert([insertPayload]);

        if (error) throw error;

        document.getElementById('cmt-nickname').value = '';
        document.getElementById('cmt-password').value = '';
        document.getElementById('cmt-content').value = '';
        document.getElementById('cmt-facetype').value = 'unknown';

        // 답글 상태 초기화
        cancelReply();

        alert(t('post_success'));
        fetchComments();

    } catch {
        alert(t('fail'));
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

/**
 * onclick 속성에서 안전하게 사용할 수 있도록 이스케이프
 * JSON.stringify 후 HTML 엔티티 변환
 */
function escapeForOnclick(text) {
    if (text === null || text === undefined) return '""';
    return JSON.stringify(String(text))
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029')
        .replace(/[&<>"']/g, function (character) {
            return {
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            }[character];
        });
}

/**
 * 더보기 메뉴 토글
 */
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

/**
 * 페이지 로드 초기화
 */
function loadInitialData() {
    console.log('🔄 초기 데이터 로딩...');
    
    // 댓글 섹션 로드
    if (document.getElementById('comment-list')) {
        fetchComments();
    }
}

// DOMContentLoaded 이벤트 리스너
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadInitialData);
} else {
    // 이미 로드된 경우 즉시 실행
    loadInitialData();
}
