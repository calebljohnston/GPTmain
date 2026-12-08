"""Check the measured bounds of late-campaign labels at the active viewport size."""

LATE_STAGES = {'shop', 'recruit', 'fort', 'fort-approach', 'next-sector'}


def assert_late_layout(page, stage):
    if stage not in LATE_STAGES:
        return
    issues = page.evaluate("""() => {
        const root = document.querySelector('dialog[open]') || document.querySelector('#game');
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const lines = [], errors = [];
        while (walker.nextNode()) {
            const node = walker.currentNode, owner = node.parentElement;
            const text = node.textContent.trim();
            if (!text || owner.closest('script,style,[aria-hidden=true]') || !owner.checkVisibility()) continue;
            const card = owner.closest('button,.gear-slot,.fight-tile');
            const bounds = card?.getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(node);
            for (const rect of range.getClientRects()) {
                if (!rect.width || !rect.height) continue;
                // Include off-screen rows inside a vertically scrollable shop.
                if (bounds && (rect.right > bounds.right + 1 || rect.left < bounds.left - 1)) {
                    errors.push('Label outside its card: ' + text);
                }
                const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
                if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
                const stack = document.elementsFromPoint(x, y);
                if (stack.some(element => element === owner || owner.contains(element))) {
                    lines.push({owner, text, rect});
                }
            }
        }
        for (let i = 0; i < lines.length; i++) {
            const a = lines[i];
            for (const b of lines.slice(i + 1)) {
                if (a.owner === b.owner) continue;
                const width = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
                const height = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
                if (width > 3 && height > 3) errors.push(a.text + ' overlaps ' + b.text);
            }
        }
        return errors;
    }""")
    assert not issues, (stage, page.viewport_size, issues)
