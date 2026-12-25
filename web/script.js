document.addEventListener('DOMContentLoaded', () => {
    // Page identification
    const pageName = (window.location.pathname.split('/').pop() || 'index.html').toLowerCase();
    const isHome = pageName === '' || pageName === 'index.html';

    // Navbar scroll effect (keep solid dark-text navbar on all non-home pages)
    const navbar = document.getElementById('navbar');

    if (navbar) {
        if (!isHome) {
            navbar.classList.add('scrolled');
            navbar.setAttribute('data-fixed-scrolled', 'true');
        }

        window.addEventListener('scroll', () => {
            if (window.scrollY > 50 || navbar.hasAttribute('data-fixed-scrolled')) {
                navbar.classList.add('scrolled');
            } else {
                navbar.classList.remove('scrolled');
            }
        });
    }

    // Mobile menu toggle
    const mobileBtn = document.querySelector('.mobile-menu-btn');
    const navLinks = document.querySelector('.nav-links');

    if (mobileBtn && navLinks) {
        mobileBtn.addEventListener('click', () => {
            navLinks.classList.toggle('active');
            const icon = mobileBtn.querySelector('i');
            if (icon) {
                if (navLinks.classList.contains('active')) {
                    icon.classList.remove('fa-bars');
                    icon.classList.add('fa-xmark');
                } else {
                    icon.classList.remove('fa-xmark');
                    icon.classList.add('fa-bars');
                }
            }
        });
    }

    // Smooth scroll for anchor links
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            const targetId = this.getAttribute('href');
            if (targetId === '#') return;

            const targetElement = document.querySelector(targetId);
            if (targetElement) {
                e.preventDefault();
                if (navLinks && navLinks.classList.contains('active')) {
                    navLinks.classList.remove('active');
                    const icon = mobileBtn ? mobileBtn.querySelector('i') : null;
                    if (icon) {
                        icon.classList.remove('fa-xmark');
                        icon.classList.add('fa-bars');
                    }
                }
                targetElement.scrollIntoView({ behavior: 'smooth' });
            }
        });
    });

    // Theme Toggle Logic
    const themeBtn = document.getElementById('theme-toggle');
    const currentTheme = localStorage.getItem('theme');

    if (currentTheme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
    } else {
        document.documentElement.removeAttribute('data-theme');
    }

    if (themeBtn) {
        const themeIcon = themeBtn.querySelector('i');

        if (currentTheme === 'dark' && themeIcon) {
            themeIcon.classList.remove('fa-moon');
            themeIcon.classList.add('fa-sun');
        }

        themeBtn.addEventListener('click', () => {
            const theme = document.documentElement.getAttribute('data-theme');
            if (theme === 'dark') {
                document.documentElement.removeAttribute('data-theme');
                localStorage.setItem('theme', 'light');
                if (themeIcon) {
                    themeIcon.classList.remove('fa-sun');
                    themeIcon.classList.add('fa-moon');
                }
            } else {
                document.documentElement.setAttribute('data-theme', 'dark');
                localStorage.setItem('theme', 'dark');
                if (themeIcon) {
                    themeIcon.classList.remove('fa-moon');
                    themeIcon.classList.add('fa-sun');
                }
            }
        });
    }

    // --- Authentication State Management ---
    const isLoggedIn = window.FlorraAPI
        ? window.FlorraAPI.isLoggedIn()
        : Boolean(localStorage.getItem('florra_token'));

    if (isLoggedIn) {
        document.querySelectorAll('a[href="login.html"]').forEach(link => {
            link.setAttribute('href', 'account.html');
        });
    }

    window.logoutUser = function (e) {
        if (e) e.preventDefault();
        if (window.FlorraAPI) {
            window.FlorraAPI.clearSession();
        } else {
            localStorage.removeItem('florra_token');
            localStorage.removeItem('florra_user');
            localStorage.removeItem('ah_session_active');
        }
        window.location.href = 'index.html';
    };

    const logoutBtn = document.querySelector('.logout-item');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', window.logoutUser);
        logoutBtn.style.cursor = 'pointer';
    }

    // --- Global Back Arrow on All Pages (except Home & Admin Dashboard) ---
    const isAdminDashboard = pageName === 'admin-dashboard.html';
    if (isAdminDashboard) {
        document.body.classList.add('is-admin-dashboard');
    }
    if (!isHome && !isAdminDashboard && !document.querySelector('.florra-back-btn')) {
        const backBtn = document.createElement('button');
        backBtn.type = 'button';
        backBtn.className = 'florra-back-btn';
        backBtn.setAttribute('aria-label', 'Go back');
        backBtn.title = 'Go Back';
        backBtn.innerHTML = '<i class="fa-solid fa-arrow-left"></i>';
        backBtn.addEventListener('click', () => {
            if (window.history.length > 1) {
                window.history.back();
            } else {
                window.location.href = pageName.startsWith('admin-') ? 'admin-dashboard.html' : 'index.html';
            }
        });
        document.body.appendChild(backBtn);
    }

    // --- Scroll Reveal Animations ---
    const revealTargets = document.querySelectorAll('.action-card, .section-header, .service-card, .cta-content, footer');
    if (revealTargets.length > 0 && 'IntersectionObserver' in window) {
        revealTargets.forEach((el, idx) => {
            el.classList.add('reveal-on-scroll');
            if (el.classList.contains('action-card') || el.classList.contains('service-card')) {
                el.style.transitionDelay = `${(idx % 4) * 75}ms`;
            }
        });

        const observer = new IntersectionObserver((entries, obs) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('is-visible');
                    obs.unobserve(entry.target);
                }
            });
        }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

        revealTargets.forEach(el => observer.observe(el));
    }

    // --- Scroll Progress Bar & Hero Parallax (rAF throttled) ---
    const progressBar = document.createElement('div');
    progressBar.id = 'florra-scroll-progress';
    document.body.appendChild(progressBar);

    const heroEl = document.querySelector('.hero');
    let scrollTicking = false;
    window.addEventListener('scroll', () => {
        if (scrollTicking) return;
        scrollTicking = true;
        requestAnimationFrame(() => {
            const scrollTop = window.scrollY;
            const docHeight = document.documentElement.scrollHeight - window.innerHeight;
            const pct = docHeight > 0 ? Math.min(100, (scrollTop / docHeight) * 100) : 0;
            progressBar.style.width = `${pct}%`;

            if (heroEl && scrollTop < window.innerHeight) {
                heroEl.style.backgroundPositionY = `${50 + scrollTop * 0.03}%`;
            }
            scrollTicking = false;
        });
    }, { passive: true });

    // --- Buttery 3D Tilt on Home Collection Cards (rAF + smooth lerp) ---
    const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (isHome && !prefersReducedMotion) {
        const tiltCards = document.querySelectorAll('.service-card');
        tiltCards.forEach(card => {
            let targetX = 0, targetY = 0;
            let currentX = 0, currentY = 0;
            let rafId = null;

            const animateTilt = () => {
                currentX += (targetX - currentX) * 0.14;
                currentY += (targetY - currentY) * 0.14;
                card.style.transform = `perspective(1000px) rotateX(${currentX.toFixed(2)}deg) rotateY(${currentY.toFixed(2)}deg) translate3d(0, -5px, 0)`;

                if (Math.abs(targetX - currentX) > 0.05 || Math.abs(targetY - currentY) > 0.05) {
                    rafId = requestAnimationFrame(animateTilt);
                } else {
                    rafId = null;
                }
            };

            card.addEventListener('mouseenter', () => {
                if (!card.classList.contains('is-visible') && card.classList.contains('reveal-on-scroll')) return;
                card.classList.add('is-tilting');
            });

            card.addEventListener('mousemove', (e) => {
                if (!card.classList.contains('is-visible') && card.classList.contains('reveal-on-scroll')) return;
                const rect = card.getBoundingClientRect();
                const x = e.clientX - rect.left;
                const y = e.clientY - rect.top;
                targetY = ((x / rect.width) - 0.5) * 6;
                targetX = (0.5 - (y / rect.height)) * 6;
                if (!rafId) rafId = requestAnimationFrame(animateTilt);
            });

            card.addEventListener('mouseleave', () => {
                if (rafId) {
                    cancelAnimationFrame(rafId);
                    rafId = null;
                }
                card.classList.remove('is-tilting');
                targetX = 0;
                targetY = 0;
                currentX = 0;
                currentY = 0;
                card.style.transform = '';
            });
        });

        // Allow pressing Enter in the home search input + smooth typing placeholder
        const homeSearch = document.getElementById('home-search');
        if (homeSearch) {
            homeSearch.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    window.location.href = 'catalog.html?q=' + encodeURIComponent(homeSearch.value);
                }
            });

            const phrases = [
                'Search marble floor tiles...',
                'Search 600x1200 glossy wall tiles...',
                'Search anti-skid bathroom tiles...',
                'Search modern kitchen backsplashes...',
                'Search wood-look bedroom tiles...'
            ];
            let pIdx = 0;
            let cIdx = 0;
            let deleting = false;
            let typingPaused = false;

            homeSearch.addEventListener('focus', () => { typingPaused = true; });
            homeSearch.addEventListener('blur', () => { typingPaused = false; });

            const typeLoop = () => {
                if (!typingPaused && !homeSearch.value) {
                    const current = phrases[pIdx];
                    if (!deleting) {
                        cIdx++;
                        homeSearch.setAttribute('placeholder', current.slice(0, cIdx));
                        if (cIdx === current.length) {
                            deleting = true;
                            setTimeout(typeLoop, 1800);
                            return;
                        }
                        setTimeout(typeLoop, 58);
                        return;
                    } else {
                        cIdx--;
                        homeSearch.setAttribute('placeholder', current.slice(0, cIdx));
                        if (cIdx === 0) {
                            deleting = false;
                            pIdx = (pIdx + 1) % phrases.length;
                            setTimeout(typeLoop, 380);
                            return;
                        }
                        setTimeout(typeLoop, 32);
                        return;
                    }
                }
                setTimeout(typeLoop, 600);
            };
            setTimeout(typeLoop, 900);
        }
    }

    // --- Live Unread Notification Bell Count ---
    const bellBadges = document.querySelectorAll('.notification-badge');
    if (bellBadges.length > 0 && isLoggedIn && window.FlorraAPI) {
        const userRole = (localStorage.getItem('florra_admin_role') || '').toLowerCase();
        const isAdminUser = Boolean(userRole) || (FlorraAPI.getUser() && FlorraAPI.getUser().user_type === 'admin');
        const endpoint = isAdminUser ? '/api/admin/notifications/' : '/api/customer/notifications/';
        FlorraAPI.apiFetch(endpoint).then(data => {
            const list = Array.isArray(data) ? data : [];
            const unread = isAdminUser
                ? list.length
                : list.filter(n => !n.is_read).length;
            bellBadges.forEach(badge => {
                if (unread > 0) {
                    badge.textContent = unread > 99 ? '99+' : String(unread);
                    badge.classList.add('has-count');
                    badge.style.display = 'inline-flex';
                } else {
                    badge.textContent = '';
                    badge.classList.remove('has-count');
                    badge.style.display = 'none';
                }
            });
        }).catch(() => {});
    }
});
