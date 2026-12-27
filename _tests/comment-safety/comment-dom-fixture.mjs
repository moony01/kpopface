// A narrow DOM double. Native Tab and Enter behavior is verified in the browser QA pass.
export function commentDomFixture() {
    const documentEvents = new Map();
    const openMenus = [];
    const fields = {};
    let activeElement;

    function control() {
        const attributes = new Map();
        const classes = new Set();
        const events = new Map();
        return {
            attributes, style: {},
            children: [],
            classList: {
                contains: (name) => classes.has(name),
                add: (name) => classes.add(name),
                remove: (name) => classes.delete(name)
            },
            setAttribute: (name, value) => attributes.set(name, value),
            focus() { activeElement = this; },
            addEventListener: (name, handler) => events.set(name, handler),
            click: () => events.get('click')?.(),
            appendChild(child) { this.children.push(child); },
            replaceChildren(...children) { this.children = children; }
        };
    }

    const document = {
        readyState: 'loading',
        documentElement: { lang: 'en' },
        get activeElement() { return activeElement; },
        getElementById: (id) => fields[id] || null,
        createElement: control,
        createTextNode: (text) => text,
        addEventListener: (name, handler) => documentEvents.set(name, handler),
        querySelectorAll: (selector) => selector.endsWith('.show')
            ? openMenus.filter((menu) => menu.classList.contains('show'))
            : openMenus,
        querySelector: () => openMenus.find((menu) => menu.classList.contains('show')) || null
    };

    return { document, documentEvents, openMenus, fields, control };
}
