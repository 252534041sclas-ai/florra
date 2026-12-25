/**
 * Florra Shared Layout Component (Navbar & Footer)
 * Single source of truth for navigation links and footer markup across florra/web/.
 *
 * Edit CUSTOMER_NAV_LINKS, ADMIN_NAV_LINKS, or FOOTER_HTML below to update all pages at once.
 */
(function (window, document) {
    'use strict';

    const CUSTOMER_NAV_LINKS = [
        { label: 'Home', href: 'index.html' },
        { label: 'Catalog', href: 'catalog.html' },
        { label: 'Quotations', href: 'quotations.html' },
        { label: 'Account', href: 'login.html', authHref: 'account.html' },
        { label: 'Book Consultation', href: 'index.html#contact', className: 'btn btn-primary btn-sm' }
    ];

    const ADMIN_NAV_LINKS = [
        { label: 'Dashboard', href: 'admin-dashboard.html' },
        { label: 'Catalog', href: 'admin-catalog.html' },
        { label: 'Inventory', href: 'admin-inventory.html' },
        { label: 'Enquiries', href: 'admin-enquiries.html' },
        { label: 'Bills', href: 'admin-bills.html' },
        { label: 'Reports', href: 'admin-reports.html' },
        { label: 'Staff', href: 'admin-staff.html' },
        { label: 'Account', href: 'admin-account.html' }
    ];

    const FOOTER_HTML = `
        <div class="container footer-container">
            <div class="footer-brand">
                <a href="index.html" class="logo">
                    <i class="fa-solid fa-gem"></i> Florra
                </a>
                <p>Curators of the world's finest architectural surfaces.</p>
            </div>
            <div class="footer-links">
                <div class="link-group">
                    <h4>Collections</h4>
                    <a href="catalog.html?category=Floor">Floor Tiles</a>
                    <a href="catalog.html?category=Wall">Wall Tiles</a>
                    <a href="catalog.html?category=Bathroom">Bathroom</a>
                    <a href="catalog.html?category=Kitchen">Kitchen</a>
                </div>
                <div class="link-group">
                    <h4>Showroom</h4>
                    <a href="about.html">About Us</a>
                    <a href="index.html#contact">Book Appointment</a>
                    <a href="calculator.html">Tile Calculator</a>
                </div>
                <div class="link-group">
                    <h4>Support</h4>
                    <a href="help-support.html">Help &amp; Support</a>
                    <a href="chatbot.html">AI Assistant</a>
                    <a href="quotations.html">Quotations</a>
                </div>
            </div>
        </div>
        <div class="footer-bottom">
            <p>&copy; 2026 Florra. All rights reserved.</p>
            <div class="social-links">
                <a href="#" aria-label="Instagram"><i class="fa-brands fa-instagram"></i></a>
                <a href="#" aria-label="Pinterest"><i class="fa-brands fa-pinterest"></i></a>
                <a href="#" aria-label="Facebook"><i class="fa-brands fa-facebook"></i></a>
            </div>
        </div>
    `;

    function getCurrentPage() {
        return (window.location.pathname.split('/').pop() || 'index.html').toLowerCase();
    }

    function isUserLoggedIn() {
        if (window.FlorraAPI && typeof window.FlorraAPI.isLoggedIn === 'function') {
            return window.FlorraAPI.isLoggedIn();
        }
        return Boolean(localStorage.getItem('florra_token'));
    }

    function renderNavbar() {
        const navbar = document.getElementById('navbar');
        if (!navbar) return;

        const pageName = getCurrentPage();
        const isAdmin = pageName.startsWith('admin-');
        const loggedIn = isUserLoggedIn();
        const links = isAdmin ? ADMIN_NAV_LINKS : CUSTOMER_NAV_LINKS;

        // Preserve any page-specific action buttons (e.g. "+ New Bill", "+ Add Product")
        const preservedActions = [];
        const existingActions = navbar.querySelector('.nav-actions');
        if (existingActions) {
            existingActions.querySelectorAll('a.btn, button:not(#theme-toggle)').forEach((el) => {
                preservedActions.push(el.outerHTML);
            });
        }

        const logoHref = isAdmin ? 'admin-dashboard.html' : 'index.html';
        const logoText = isAdmin ? 'Florra Admin' : 'Florra';

        const navLinksHtml = links.map((link) => {
            const href = (loggedIn && link.authHref) ? link.authHref : link.href;
            const linkPage = link.href.split('#')[0].toLowerCase();
            const isActive = !link.className && linkPage === pageName;
            const classes = [link.className || '', isActive ? 'active' : ''].filter(Boolean).join(' ');
            const classAttr = classes ? ` class="${classes}"` : '';
            return `<li><a href="${href}"${classAttr}>${link.label}</a></li>`;
        }).join('');

        const customerIconActions = isAdmin ? '' : `
            <a href="notifications.html" class="nav-icon-btn" aria-label="Notifications">
                <i class="fa-regular fa-bell"></i>
                <span class="notification-badge"></span>
            </a>
            <a href="${loggedIn ? 'account.html' : 'login.html'}" class="nav-icon-btn" aria-label="Profile">
                <i class="fa-regular fa-user"></i>
            </a>
        `;

        const isDark = localStorage.getItem('theme') === 'dark';
        const themeIconClass = isDark ? 'fa-sun' : 'fa-moon';

        navbar.innerHTML = `
            <div class="container nav-container">
                <a href="${logoHref}" class="logo">
                    <i class="fa-solid fa-gem"></i> ${logoText}
                </a>
                <ul class="nav-links">
                    ${navLinksHtml}
                </ul>
                <div class="nav-actions">
                    ${preservedActions.join('')}
                    ${customerIconActions}
                    <button id="theme-toggle" class="theme-toggle-btn" aria-label="Toggle Theme">
                        <i class="fa-solid ${themeIconClass}"></i>
                    </button>
                    <div class="mobile-menu-btn">
                        <i class="fa-solid fa-bars"></i>
                    </div>
                </div>
            </div>
        `;
    }

    function renderFooter() {
        const footer = document.querySelector('footer');
        if (!footer) return;
        footer.innerHTML = FOOTER_HTML;
    }

    function init() {
        renderNavbar();
        renderFooter();
    }

    window.FlorraLayout = {
        CUSTOMER_NAV_LINKS,
        ADMIN_NAV_LINKS,
        renderNavbar,
        renderFooter,
        init
    };

    // Hydrate immediately when loaded right before script.js
    init();
})(window, document);
