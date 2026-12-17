const viewer = document.querySelector('#report-viewer');

// Leave ordinary file links intact for browsers without dialogs and for new tabs.
if (viewer.showModal) {
    for (const link of document.querySelectorAll('.report a')) {
        link.setAttribute('aria-haspopup', 'dialog');
        link.addEventListener('click', event => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
            event.preventDefault();
            link.focus({ preventScroll: true });

            // A quick reopen can precede the previous dialog's queued close event.
            viewer.querySelector('iframe')?.remove();
            const frame = document.createElement('iframe');
            frame.title = viewer.getAttribute('aria-label');
            frame.src = link.href;
            frame.addEventListener('load', () => {
                // Escape inside the document does not bubble to the dialog.
                frame.contentDocument?.addEventListener('keydown', event => {
                    if (event.key === 'Escape') viewer.close();
                });
            });
            viewer.append(frame);
            viewer.showModal();
        });
    }
    viewer.querySelector('button').addEventListener('click', () => viewer.close());
    viewer.addEventListener('click', event => {
        if (event.target === viewer) viewer.close();
    });
    viewer.addEventListener('close', () => {
        if (!viewer.open) viewer.querySelector('iframe')?.remove();
    });
}
