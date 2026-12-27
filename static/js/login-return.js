// A single-use navigation hint, separate from local analysis data and common authentication.
(function () {
    'use strict';
    const key = 'kpopface_return_48';
    const draftKey = 'kpopface_comment_draft_78';
    const ttl = 15 * 60 * 1000;
    const lang = document.documentElement.lang;
    const path = lang === 'ko' ? '/kpopface/' : '/kpopface/' + lang + '/';
    let outgoing = null;
    let position = { page: 1, anchor: null, reply: false };
    let beforePrompt = null;

    function visible(preferred) {
        const rows = document.querySelectorAll?.('.comment-item') || [];
        for (const item of preferred ? [preferred, ...rows] : rows) {
            const rect = item.getBoundingClientRect();
            if (rect.bottom > 70 && rect.top < window.innerHeight) {
                return { anchor: item.id.slice('comment-'.length), offset: Math.round(rect.top) };
            }
        }
        return null;
    }

    function valid(hint) {
        return hint && hint.lang === lang && ['test', 'basic', 'detail'].includes(hint.screen)
            && Number.isInteger(hint.page) && hint.page > 0 && hint.page <= 999999999
            && (hint.anchor === null || (typeof hint.anchor === 'string' && /^[1-9]\d{0,18}$/.test(hint.anchor)))
            && (hint.offset === undefined || (hint.anchor
                && Number.isSafeInteger(hint.offset) && Math.abs(hint.offset) <= 100000))
            && typeof hint.reply === 'boolean' && Number.isSafeInteger(hint.expires)
            && hint.expires > Date.now() && hint.expires <= Date.now() + ttl;
    }

    function validText(value) {
        return typeof value === 'string' && value.length <= 500;
    }

    function validDraft(draft) {
        return draft?.lang === lang && document.documentElement.lang === lang
            && [path, path + 'index.html'].includes(window.location.pathname)
            && typeof draft.returnId === 'string'
            && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(draft.returnId)
            && Number.isSafeInteger(draft.expires) && draft.expires > Date.now()
            && draft.expires <= Date.now() + 10 * 60 * 1000
            && Number.isInteger(draft.page) && draft.page > 0 && draft.page <= 999999999
            && (draft.parent === null || (typeof draft.parent === 'string' && /^[1-9]\d{0,18}$/.test(draft.parent)))
            && validText(draft.content) && !!draft.content.trim() && validText(draft.original)
            && Number.isInteger(draft.start) && Number.isInteger(draft.end)
            && draft.start >= 0 && draft.start <= draft.end && draft.end <= draft.content.length
            && ['forward', 'backward', 'none'].includes(draft.direction)
            && Number.isSafeInteger(draft.top) && Math.abs(draft.top) <= 100000;
    }

    function takeDraft() {
        try {
            const raw = sessionStorage.getItem(draftKey);
            sessionStorage.removeItem(draftKey);
            const draft = JSON.parse(raw);
            return validDraft(draft) ? draft : null;
        } catch { return null; }
    }

    // Only a synchronous, explicit composer launch may save text. Header login
    // and the existing reading hint never carry the editor or the result.
    async function login(auth, draft) {
        const attempt = { draft, saved: false };
        outgoing = attempt;
        try {
            const navigation = auth.login({ app: 'kpopface', lang, intent: 'comment' });
            outgoing = null;
            await navigation;
            if (!attempt.saved) throw Error('Missing comment handoff');
        } catch (error) {
            outgoing = null;
            takeDraft();
            throw error;
        }
    }

    window.addEventListener('moony:before-login', event => {
        const detail = event?.detail;
        if (outgoing || detail?.intent === 'comment') {
            try {
                if (!outgoing || outgoing.saved || detail?.app !== 'kpopface'
                    || detail.lang !== lang || detail.intent !== 'comment') throw Error();
                const draft = { ...outgoing.draft, lang, returnId: detail.returnId, expires: detail.expires };
                if (!validDraft(draft)) throw Error();
                sessionStorage.setItem(draftKey, JSON.stringify(draft));
                outgoing.saved = true;
            } catch {
                event?.preventDefault();
                return;
            }
        }
        const hint = { ...position, lang, screen: window.KpopfaceFreeResult?.screen() || 'test', expires: Date.now() + ttl };
        // The provider prompt expands above the list. Respect a later user scroll.
        const reading = beforePrompt && beforePrompt.scroll === window.scrollY ? beforePrompt.reading : null;
        if (!hint.reply) {
            Object.assign(hint, reading || visible());
        } else if (beforePrompt) {
            // A different visible row must never replace the selected parent.
            const parent = reading || visible(document.getElementById('comment-' + hint.anchor));
            if (parent?.anchor === hint.anchor) hint.offset = parent.offset;
        }
        try {
            sessionStorage.removeItem(key);
            if (valid(hint)) sessionStorage.setItem(key, JSON.stringify(hint));
        } catch {
            if (outgoing) event.preventDefault();
        }
    });

    window.KpopfaceReturn = {
        visible,
        login,
        takeDraft,
        validDraft,
        position(page, anchor, reply, reading = null) {
            position = { page, anchor, reply };
            beforePrompt = reading ? { reading, scroll: window.scrollY } : null;
        },
        take() {
            try {
                const raw = sessionStorage.getItem(key);
                sessionStorage.removeItem(key);
                const hint = JSON.parse(raw);
                return valid(hint) ? hint : null;
            } catch { return null; }
        }
    };
}());
