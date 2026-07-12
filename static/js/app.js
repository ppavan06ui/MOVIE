// ==========================================================================
// CinePass - SPA Client Router & Application Logic
// ==========================================================================

// Global App State
const state = {
    user: null,
    movies: [],
    theatres: [],
    screens: [],
    shows: [],
    selectedSeats: [],
    bookingShow: null,
    activeAdminTab: 'dashboard'
};

// Base Fetch API Wrapper
async function apiFetch(url, options = {}) {
    const defaultHeaders = {
        'Content-Type': 'application/json'
    };
    
    // Automatically include session cookies
    options.credentials = 'include';
    options.headers = { ...defaultHeaders, ...options.headers };
    
    if (options.body && typeof options.body === 'object') {
        options.body = JSON.stringify(options.body);
    }
    
    try {
        const response = await fetch(url, options);
        const data = await response.json();
        
        if (!response.ok) {
            return { error: data.error || 'Something went wrong', status: response.status };
        }
        return { data, status: response.status };
    } catch (err) {
        return { error: 'Network communication failure' };
    }
}

// Toast Alert System
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    let icon = 'fa-info-circle';
    if (type === 'success') icon = 'fa-check-circle';
    if (type === 'danger') icon = 'fa-exclamation-circle';
    
    toast.innerHTML = `
        <i class="fa-solid ${icon}"></i>
        <span>${message}</span>
    `;
    
    container.appendChild(toast);
    
    setTimeout(() => {
        toast.style.animation = 'slideIn 0.3s ease reverse forwards';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// Initialize Application
document.addEventListener('DOMContentLoaded', async () => {
    // 1. Check if user is logged in
    await checkAuthSession();
    
    // 2. Setup Hash Router
    window.addEventListener('hashchange', router);
    
    // 3. Initialize first route
    await router();
    
    // 4. Hide Loader
    const loader = document.getElementById('app-loader');
    if (loader) {
        loader.style.opacity = '0';
        setTimeout(() => loader.style.display = 'none', 500);
    }
    
    // 5. Header Search Listener
    const searchInput = document.getElementById('movie-search-input');
    if (searchInput) {
        searchInput.addEventListener('input', debounce((e) => {
            const val = e.target.value;
            if (window.location.hash === '#/' || window.location.hash === '') {
                renderMoviesGrid(val);
            } else {
                // If they search from elsewhere, redirect to home with search param
                window.location.hash = `#/search/${encodeURIComponent(val)}`;
            }
        }, 300));
    }
});

// Debounce helper
function debounce(func, wait) {
    let timeout;
    return function(...args) {
        clearTimeout(timeout);
        timeout = setTimeout(() => func.apply(this, args), wait);
    };
}

// Session Check
async function checkAuthSession() {
    const res = await apiFetch('/api/profile');
    if (res.data && !res.error) {
        state.user = res.data;
        updateHeaderAuth(true);
    } else {
        state.user = null;
        updateHeaderAuth(false);
    }
}

// Update Header Authentication View
function updateHeaderAuth(isAuthenticated) {
    const authSection = document.getElementById('auth-header-section');
    if (!authSection) return;
    
    const customerLinks = document.querySelectorAll('.customer-only');
    const adminLinks = document.querySelectorAll('.admin-only');
    
    if (isAuthenticated) {
        // Handle Admin links visibility
        if (state.user.role === 'admin') {
            adminLinks.forEach(el => el.style.display = 'flex');
            customerLinks.forEach(el => el.style.display = 'none');
        } else {
            adminLinks.forEach(el => el.style.display = 'none');
            customerLinks.forEach(el => el.style.display = 'flex');
        }
        
        authSection.innerHTML = `
            <div class="profile-dropdown" onclick="toggleProfileMenu()">
                <div class="profile-trigger">
                    <i class="fa-solid fa-user-circle"></i>
                    <span>${state.user.name}</span>
                    <i class="fa-solid fa-chevron-down"></i>
                </div>
                <div class="profile-menu" id="header-profile-menu">
                    <a href="#/profile"><i class="fa-solid fa-user-gear"></i> Manage Profile</a>
                    <a href="#/bookings" class="customer-only"><i class="fa-solid fa-history"></i> My Bookings</a>
                    <a href="javascript:void(0)" onclick="handleLogout()"><i class="fa-solid fa-sign-out-alt"></i> Logout</a>
                </div>
            </div>
        `;
    } else {
        adminLinks.forEach(el => el.style.display = 'none');
        customerLinks.forEach(el => el.style.display = 'none');
        
        authSection.innerHTML = `
            <button class="btn btn-secondary btn-sm" onclick="window.location.hash = '#/register'">Sign Up</button>
            <button class="btn btn-primary btn-sm" onclick="window.location.hash = '#/login'"><i class="fa-solid fa-sign-in-alt"></i> Login</button>
        `;
    }
}

function toggleProfileMenu() {
    const menu = document.getElementById('header-profile-menu');
    if (menu) {
        menu.style.display = menu.style.display === 'flex' ? 'none' : 'flex';
    }
}

// Close profile dropdown when clicking outside
window.addEventListener('click', (e) => {
    const dropdown = document.querySelector('.profile-dropdown');
    const menu = document.getElementById('header-profile-menu');
    if (menu && dropdown && !dropdown.contains(e.target)) {
        menu.style.display = 'none';
    }
});

// Logout action
async function handleLogout() {
    const res = await apiFetch('/api/logout', { method: 'POST' });
    if (res.status === 200) {
        state.user = null;
        updateHeaderAuth(false);
        showToast('Logged out successfully', 'success');
        window.location.hash = '#/';
    } else {
        showToast('Logout failed', 'danger');
    }
}

// Router map
async function router() {
    const hash = window.location.hash || '#/';
    const container = document.getElementById('main-content-area');
    if (!container) return;
    
    // Active navigation class adjustment
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    
    // Hide search bar on non-browse pages
    const searchBox = document.getElementById('header-search-box');
    if (searchBox) {
        if (hash === '#/' || hash.startsWith('#/search/')) {
            searchBox.style.display = 'block';
        } else {
            searchBox.style.display = 'none';
        }
    }

    // Modal cleanup on route changes
    closeModal();
    
    // Routes Routing Setup
    if (hash === '#/') {
        document.getElementById('nav-home')?.classList.add('active');
        await renderHome(container);
    } else if (hash.startsWith('#/search/')) {
        const query = decodeURIComponent(hash.split('#/search/')[1] || '');
        await renderHome(container, query);
    } else if (hash.startsWith('#/movie/')) {
        const movieId = hash.split('#/movie/')[1];
        await renderMovieDetails(container, movieId);
    } else if (hash.startsWith('#/seat-booking/')) {
        const showId = hash.split('#/seat-booking/')[1];
        await renderSeatBooking(container, showId);
    } else if (hash.startsWith('#/ticket/')) {
        const bookingId = hash.split('#/ticket/')[1];
        await renderTicket(container, bookingId);
    } else if (hash === '#/bookings') {
        document.getElementById('nav-bookings')?.classList.add('active');
        await renderBookingsHistory(container);
    } else if (hash === '#/login') {
        renderLogin(container);
    } else if (hash === '#/register') {
        renderRegister(container);
    } else if (hash === '#/profile') {
        renderProfile(container);
    } else if (hash.startsWith('#/admin/')) {
        document.getElementById('nav-admin-dashboard')?.classList.add('active');
        if (!state.user || state.user.role !== 'admin') {
            showToast('Access denied. Admins only.', 'danger');
            window.location.hash = '#/';
            return;
        }
        const section = hash.split('#/admin/')[1] || 'dashboard';
        await renderAdminPortal(container, section);
    } else {
        container.innerHTML = `
            <div style="text-align: center; padding: 100px 0;">
                <h2>404 - Cinema View Not Found</h2>
                <p style="color: var(--text-muted); margin-top: 15px;">Lights out! The page you're looking for doesn't exist.</p>
                <a href="#/" class="btn btn-primary" style="margin-top: 30px;">Back to Home</a>
            </div>
        `;
    }
}

// --------------------------------------------------------------------------
// View Controllers
// --------------------------------------------------------------------------

// 1. Home View
async function renderHome(container, searchQuery = '') {
    container.innerHTML = `
        <!-- Hero/Featured Banner -->
        <div id="featured-banner-area"></div>
        
        <!-- Filter Panel -->
        <div class="filter-panel">
            <div class="filter-badge active" id="genre-all" onclick="filterByGenre('')">All Genres</div>
            <div class="filter-badge" id="genre-action" onclick="filterByGenre('Action')">Action</div>
            <div class="filter-badge" id="genre-sci-fi" onclick="filterByGenre('Sci-Fi')">Sci-Fi</div>
            <div class="filter-badge" id="genre-drama" onclick="filterByGenre('Drama')">Drama</div>
            <div class="filter-badge" id="genre-comedy" onclick="filterByGenre('Comedy')">Comedy</div>
            <div style="width: 2px; background-color: var(--border-color); margin: 0 10px;"></div>
            <div class="filter-badge" id="lang-all" onclick="filterByLanguage('')">All Languages</div>
            <div class="filter-badge" id="lang-telugu" onclick="filterByLanguage('Telugu')">Telugu</div>
            <div class="filter-badge" id="lang-tamil" onclick="filterByLanguage('Tamil')">Tamil</div>
            <div class="filter-badge" id="lang-hindi" onclick="filterByLanguage('Hindi')">Hindi</div>
            <div class="filter-badge" id="lang-english" onclick="filterByLanguage('English')">English</div>
        </div>

        <!-- Latest Movies Catalog -->
        <div class="section-header">
            <h3 id="catalog-title">Latest Releases</h3>
        </div>
        <div class="movie-grid" id="movies-catalog-grid">
            <div class="spinner" style="margin: 50px auto;"></div>
        </div>
    `;

    // Retrieve movies
    const res = await apiFetch('/api/movies');
    if (res.data) {
        state.movies = res.data;
        renderFeaturedBanner();
        renderMoviesGrid(searchQuery);
    } else {
        container.innerHTML = `<p class="danger">Failed to load movies listing.</p>`;
    }
}

function renderFeaturedBanner() {
    const bannerArea = document.getElementById('featured-banner-area');
    if (!bannerArea || state.movies.length === 0) return;
    
    // Choose Kalki or first movie as featured
    const featured = state.movies.find(m => m.title.includes('Kalki')) || state.movies[0];
    
    bannerArea.innerHTML = `
        <div class="featured-section">
            <div class="featured-slide" style="background-image: url('${featured.banner || 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1200&q=80'}');">
                <div class="slide-content">
                    <span class="movie-genre">${featured.genre}</span>
                    <h2>${featured.title}</h2>
                    <div class="movie-meta-bar">
                        <span class="rating-badge"><i class="fa-solid fa-star"></i> ${featured.rating}</span>
                        <span><i class="fa-regular fa-clock"></i> ${featured.duration}</span>
                        <span><i class="fa-solid fa-closed-captioning"></i> ${featured.language}</span>
                    </div>
                    <p class="desc">${featured.description || 'Experience the cinematic marvel on the big screen today.'}</p>
                    <div style="display: flex; gap: 15px;">
                        <a href="#/movie/${featured._id}" class="btn btn-primary"><i class="fa-solid fa-ticket"></i> Book Now</a>
                        <button class="btn btn-secondary" onclick="openTrailerModal('${featured.trailer}')"><i class="fa-solid fa-play"></i> Watch Trailer</button>
                    </div>
                </div>
            </div>
        </div>
    `;
}

function renderMoviesGrid(searchVal = '', genreFilter = '', langFilter = '') {
    const grid = document.getElementById('movies-catalog-grid');
    if (!grid) return;
    
    let filtered = state.movies;
    
    if (searchVal) {
        filtered = filtered.filter(m => m.title.toLowerCase().includes(searchVal.toLowerCase()));
        document.getElementById('catalog-title').innerText = `Search results for "${searchVal}"`;
    } else if (genreFilter) {
        filtered = filtered.filter(m => m.genre.toLowerCase() === genreFilter.toLowerCase());
        document.getElementById('catalog-title').innerText = `${genreFilter} Movies`;
    } else if (langFilter) {
        filtered = filtered.filter(m => m.language.toLowerCase() === langFilter.toLowerCase());
        document.getElementById('catalog-title').innerText = `${langFilter} Movies`;
    } else {
        document.getElementById('catalog-title').innerText = `Latest Releases`;
    }
    
    if (filtered.length === 0) {
        grid.innerHTML = `
            <div style="grid-column: 1/-1; text-align: center; padding: 50px 0; color: var(--text-muted);">
                <i class="fa-solid fa-film-slash" style="font-size: 3rem; margin-bottom: 15px;"></i>
                <p>No movies matched your current filters.</p>
            </div>
        `;
        return;
    }
    
    grid.innerHTML = filtered.map(m => `
        <div class="movie-card">
            <div class="poster-wrapper">
                <img src="${m.poster || 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?auto=format&fit=crop&w=400&q=80'}" alt="${m.title}">
                <div class="poster-overlay">
                    <span class="rating-badge"><i class="fa-solid fa-star"></i> ${m.rating}</span>
                </div>
            </div>
            <div class="movie-info">
                <h4>${m.title}</h4>
                <div class="movie-tags">
                    <span class="movie-tag">${m.genre}</span>
                    <span class="movie-tag">${m.language}</span>
                </div>
                <div class="movie-card-bottom">
                    <span class="movie-duration"><i class="fa-regular fa-clock"></i> ${m.duration}</span>
                    <a href="#/movie/${m._id}" class="btn btn-primary btn-sm">Book</a>
                </div>
            </div>
        </div>
    `).join('');
}

// Client filtering triggers
window.filterByGenre = function(genre) {
    document.querySelectorAll('.filter-panel .filter-badge').forEach(el => el.classList.remove('active'));
    if (genre) {
        const id = genre.toLowerCase() === 'sci-fi' ? 'genre-sci-fi' : `genre-${genre.toLowerCase()}`;
        document.getElementById(id)?.classList.add('active');
    } else {
        document.getElementById('genre-all')?.classList.add('active');
    }
    renderMoviesGrid('', genre, '');
};

window.filterByLanguage = function(lang) {
    document.querySelectorAll('.filter-panel .filter-badge').forEach(el => el.classList.remove('active'));
    if (lang) {
        document.getElementById(`lang-${lang.toLowerCase()}`)?.classList.add('active');
    } else {
        document.getElementById('lang-all')?.classList.add('active');
    }
    renderMoviesGrid('', '', lang);
};

// Trailer Modal Trigger
window.openTrailerModal = function(url) {
    if (!url) {
        showToast('Trailer link unavailable', 'info');
        return;
    }
    // Convert watch link to embed link
    let embedUrl = url;
    if (url.includes('youtube.com/watch?v=')) {
        embedUrl = url.replace('watch?v=', 'embed/');
    } else if (url.includes('youtu.be/')) {
        embedUrl = url.replace('youtu.be/', 'youtube.com/embed/');
    }
    
    openModal(`
        <div class="trailer-iframe-wrapper">
            <iframe src="${embedUrl}?autoplay=1" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
        </div>
    `);
};

// 2. Movie Details View
async function renderMovieDetails(container, movieId) {
    container.innerHTML = `<div class="spinner" style="margin: 100px auto;"></div>`;
    
    const movieRes = await apiFetch(`/api/movies/${movieId}`);
    const showsRes = await apiFetch(`/api/shows/movie/${movieId}`);
    
    if (movieRes.error || !movieRes.data) {
        container.innerHTML = `<p class="danger">Movie details load failure.</p>`;
        return;
    }
    
    const movie = movieRes.data;
    const shows = showsRes.data || [];
    
    // Group shows by Theatre name
    const showsByTheatre = {};
    shows.forEach(sh => {
        if (sh.status === 'Disabled') return;
        const thName = sh.theatre ? sh.theatre.theatreName : 'General Cinema';
        const thId = sh.theatreId;
        const city = sh.theatre ? sh.theatre.city : '';
        const address = sh.theatre ? sh.theatre.address : '';
        
        if (!showsByTheatre[thName]) {
            showsByTheatre[thName] = {
                theatreId: thId,
                city,
                address,
                slots: []
            };
        }
        showsByTheatre[thName].slots.push(sh);
    });
    
    container.innerHTML = `
        <div class="movie-detail-container">
            <!-- Hero details Backdrop Banner -->
            <div class="movie-detail-hero">
                <div class="detail-backdrop" style="background-image: url('${movie.banner || 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1200&q=80'}');"></div>
                <div class="detail-content-wrap">
                    <div class="detail-poster">
                        <img src="${movie.poster || 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?auto=format&fit=crop&w=400&q=80'}" alt="${movie.title}">
                    </div>
                    <div class="detail-info">
                        <div class="movie-tags">
                            <span class="movie-tag">${movie.genre}</span>
                            <span class="movie-tag">${movie.language}</span>
                        </div>
                        <h1 class="detail-title">${movie.title}</h1>
                        <div class="movie-meta-bar">
                            <span class="rating-badge"><i class="fa-solid fa-star"></i> ${movie.rating}</span>
                            <span><i class="fa-regular fa-clock"></i> ${movie.duration}</span>
                            <span>Released: ${movie.releaseDate || 'N/A'}</span>
                        </div>
                        <p class="description">${movie.description || 'No description available.'}</p>
                    </div>
                </div>
            </div>

            <!-- Booking and Media Section -->
            <div class="theatre-schedule-section">
                <!-- Left: Theatre list -->
                <div class="theatre-list-container">
                    <div class="section-header" style="margin-bottom: 20px;">
                        <h3>Available Show Times</h3>
                    </div>
                    
                    ${Object.keys(showsByTheatre).length === 0 ? `
                        <div style="text-align: center; padding: 40px; color: var(--text-muted);">
                            <i class="fa-regular fa-calendar-times" style="font-size: 2.5rem; margin-bottom: 15px;"></i>
                            <p>No active shows scheduled for this movie. Check back soon!</p>
                        </div>
                    ` : `
                        <div class="theatre-list">
                            ${Object.entries(showsByTheatre).map(([name, data]) => `
                                <div class="theatre-item">
                                    <div class="theatre-header-info">
                                        <h4>${name}</h4>
                                        <p><i class="fa-solid fa-location-dot"></i> ${data.address} (${data.city})</p>
                                    </div>
                                    <div class="time-slots">
                                        ${data.slots.map(slot => `
                                            <div class="time-slot" onclick="selectShow('${slot._id}')">
                                                <strong>${slot.showTime}</strong>
                                                <div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 4px;">
                                                    ${slot.screen ? slot.screen.screenName : 'Screen'} • ₹${slot.ticketPrice}
                                                </div>
                                            </div>
                                        `).join('')}
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    `}
                </div>

                <!-- Right: Media Player Preview panel -->
                <div class="side-media-panel">
                    <h4>Trailer & Preview</h4>
                    <div style="margin-top: 15px;">
                        ${movie.trailer ? `
                            <div class="trailer-iframe-wrapper">
                                <iframe src="${movie.trailer.replace('watch?v=', 'embed/')}?autoplay=0" frameborder="0" allowfullscreen></iframe>
                            </div>
                        ` : `
                            <div style="text-align: center; padding: 40px; color: var(--text-muted); border: 1px dashed var(--border-color); border-radius: 8px;">
                                <i class="fa-brands fa-youtube" style="font-size: 2rem; margin-bottom: 10px;"></i>
                                <p>Trailer preview unavailable.</p>
                            </div>
                        `}
                    </div>
                </div>
            </div>
        </div>
    `;
}

window.selectShow = function(showId) {
    if (!state.user) {
        showToast('Please login to select seats and book tickets', 'danger');
        window.location.hash = '#/login';
        return;
    }
    window.location.hash = `#/seat-booking/${showId}`;
};

// 3. Seat Booking View
async function renderSeatBooking(container, showId) {
    container.innerHTML = `<div class="spinner" style="margin: 100px auto;"></div>`;
    
    const showRes = await apiFetch(`/api/shows/${showId}`);
    const seatsRes = await apiFetch(`/api/seats/${showId}`);
    
    if (showRes.error || !showRes.data) {
        container.innerHTML = `<p class="danger">Failed to load show configuration.</p>`;
        return;
    }
    
    const show = showRes.data;
    const bookedSeats = seatsRes.data ? seatsRes.data.bookedSeats : [];
    
    state.bookingShow = show;
    state.selectedSeats = [];
    
    // Generate Row structure. Assume 120 seats: 10 Rows (A-J), 12 seats each
    const totalSeats = show.screen ? show.screen.totalSeats : 120;
    const seatsPerRow = 12;
    const rowsCount = Math.ceil(totalSeats / seatsPerRow);
    
    let seatingChartHTML = '';
    
    for (let r = 0; r < rowsCount; r++) {
        const rowChar = String.fromCharCode(65 + r); // A, B, C...
        let rowSeatsHTML = '';
        
        for (let s = 1; s <= seatsPerRow; s++) {
            const seatNum = `${rowChar}${s}`;
            const isBooked = bookedSeats.includes(seatNum);
            const statusClass = isBooked ? 'occupied' : '';
            const statusAttr = isBooked ? 'disabled' : '';
            
            rowSeatsHTML += `
                <div class="seat ${statusClass}" data-seat="${seatNum}" ${statusAttr} onclick="toggleSeat('${seatNum}', this)">
                    ${s}
                </div>
            `;
        }
        
        seatingChartHTML += `
            <div class="seat-row">
                <div class="row-label">${rowChar}</div>
                ${rowSeatsHTML}
            </div>
        `;
    }
    
    container.innerHTML = `
        <div class="booking-flow-container">
            <!-- Seat map card -->
            <div class="seat-selection-card">
                <h2 style="font-family: var(--font-heading); margin-bottom: 30px;">Select Seats</h2>
                
                <div class="screen-container">
                    <div class="screen-curve"></div>
                    <p>All Eyes Here (Screen)</p>
                </div>

                <div class="seating-chart">
                    ${seatingChartHTML}
                </div>

                <div class="seating-legend">
                    <div class="legend-item">
                        <div class="legend-box" style="background-color: #20273a; border: 1px solid rgba(255, 255, 255, 0.05);"></div>
                        <span>Available</span>
                    </div>
                    <div class="legend-item">
                        <div class="legend-box" style="background-color: var(--primary);"></div>
                        <span>Selected</span>
                    </div>
                    <div class="legend-item">
                        <div class="legend-box" style="background-color: #d62231;"></div>
                        <span>Occupied</span>
                    </div>
                </div>
            </div>

            <!-- Booking checkout details -->
            <div class="booking-summary-panel">
                <h4>Booking Summary</h4>
                <div class="summary-row">
                    <span class="label">Movie</span>
                    <span class="val">${show.movie ? show.movie.title : 'Movie'}</span>
                </div>
                <div class="summary-row">
                    <span class="label">Theatre</span>
                    <span class="val">${show.theatre ? show.theatre.theatreName : 'Theatre'}</span>
                </div>
                <div class="summary-row">
                    <span class="label">Screen</span>
                    <span class="val">${show.screen ? show.screen.screenName : 'Screen'}</span>
                </div>
                <div class="summary-row">
                    <span class="label">Date & Time</span>
                    <span class="val">${show.showDate} at ${show.showTime}</span>
                </div>
                <div class="summary-row" style="border-top: 1px solid var(--border-color); padding-top: 15px; margin-top: 15px;">
                    <span class="label">Ticket Price</span>
                    <span class="val">₹${show.ticketPrice}</span>
                </div>
                <div class="summary-row">
                    <span class="label">Selected Seats</span>
                    <span class="val" id="summary-seats-val">-</span>
                </div>
                
                <!-- Payment methods -->
                <div class="form-group" style="margin-top: 20px;">
                    <label>Select Payment Method</label>
                    <select id="booking-payment-method">
                        <option value="UPI">UPI</option>
                        <option value="Credit/Debit Card">Credit/Debit Card</option>
                        <option value="Wallet">Wallet</option>
                        <option value="Cash at Counter">Cash at Counter</option>
                    </select>
                </div>
                
                <div class="summary-row total">
                    <span class="label" style="color: inherit;">Total Payable</span>
                    <span class="val" id="summary-total-val">₹0</span>
                </div>

                <button class="btn btn-primary" style="width: 100%; margin-top: 25px;" id="book-ticket-btn" onclick="submitSeatBooking()" disabled>
                    <i class="fa-solid fa-credit-card"></i> Proceed to Pay
                </button>
            </div>
        </div>
    `;
}

window.toggleSeat = function(seatNum, element) {
    if (element.classList.contains('occupied')) return;
    
    const index = state.selectedSeats.indexOf(seatNum);
    if (index > -1) {
        state.selectedSeats.splice(index, 1);
        element.classList.remove('selected');
    } else {
        state.selectedSeats.push(seatNum);
        element.classList.add('selected');
    }
    
    // Update summary panel
    const seatsVal = document.getElementById('summary-seats-val');
    const totalVal = document.getElementById('summary-total-val');
    const payBtn = document.getElementById('book-ticket-btn');
    
    if (state.selectedSeats.length > 0) {
        seatsVal.innerText = state.selectedSeats.join(', ');
        const total = state.bookingShow.ticketPrice * state.selectedSeats.length;
        totalVal.innerText = `₹${total}`;
        payBtn.disabled = false;
    } else {
        seatsVal.innerText = '-';
        totalVal.innerText = '₹0';
        payBtn.disabled = true;
    }
};

window.submitSeatBooking = async function() {
    if (state.selectedSeats.length === 0) return;
    
    const paymentMethod = document.getElementById('booking-payment-method').value;
    const total = state.bookingShow.ticketPrice * state.selectedSeats.length;
    
    const payload = {
        showId: state.bookingShow._id,
        seats: state.selectedSeats,
        paymentMethod: paymentMethod,
        totalAmount: total
    };
    
    showToast('Processing transaction...', 'info');
    
    const res = await apiFetch('/api/seats/book', {
        method: 'PUT',
        body: payload
    });
    
    if (res.error) {
        showToast(res.error, 'danger');
    } else {
        showToast('Ticket Booked Successfully!', 'success');
        // Redirect to receipt ticket confirmation
        window.location.hash = `#/ticket/${res.data._id}`;
    }
};

// 4. Booking Confirmation Ticket View
async function renderTicket(container, bookingId) {
    container.innerHTML = `<div class="spinner" style="margin: 100px auto;"></div>`;
    
    const res = await apiFetch(`/api/bookings/${bookingId}`);
    if (res.error || !res.data) {
        container.innerHTML = `<p class="danger">Failed to load booking details.</p>`;
        return;
    }
    
    const booking = res.data;
    const show = booking.show || {};
    
    container.innerHTML = `
        <div style="text-align: center; margin-bottom: 20px;">
            <div style="display: inline-block; padding: 12px; border-radius: 50%; background-color: rgba(46, 196, 182, 0.1); color: var(--success); font-size: 2.5rem; margin-bottom: 15px;">
                <i class="fa-solid fa-circle-check"></i>
            </div>
            <h2>Booking Confirmed!</h2>
            <p style="color: var(--text-muted);">Please present this digital receipt at the counter.</p>
        </div>

        <div class="ticket-receipt-card">
            <div class="ticket-header-strip">
                <h3>CINEMA ENTRY BOARDING PASS</h3>
            </div>
            
            <div class="ticket-body-info">
                <div class="ticket-movie-title">${show.movie ? show.movie.title : 'Movie Title'}</div>
                
                <div class="ticket-grid">
                    <div class="ticket-field">
                        <span class="lbl">Theatre</span>
                        <span class="val">${show.theatre ? show.theatre.theatreName : 'Cinema'}</span>
                    </div>
                    <div class="ticket-field">
                        <span class="lbl">Location</span>
                        <span class="val">${show.theatre ? show.theatre.city : 'City'}</span>
                    </div>
                    <div class="ticket-field">
                        <span class="lbl">Screen</span>
                        <span class="val">${show.screen ? show.screen.screenName : 'Screen'}</span>
                    </div>
                    <div class="ticket-field">
                        <span class="lbl">Show Timing</span>
                        <span class="val">${show.showDate} • ${show.showTime}</span>
                    </div>
                    <div class="ticket-field">
                        <span class="lbl">Selected Seats</span>
                        <span class="val" style="color: var(--primary);">${booking.seats.join(', ')}</span>
                    </div>
                    <div class="ticket-field">
                        <span class="lbl">Total Cost</span>
                        <span class="val">₹${booking.totalAmount}</span>
                    </div>
                    <div class="ticket-field">
                        <span class="lbl">Payment Method</span>
                        <span class="val">${booking.paymentMethod}</span>
                    </div>
                    <div class="ticket-field">
                        <span class="lbl">Booking Status</span>
                        <span class="val" style="color: var(--success);">${booking.status}</span>
                    </div>
                </div>
                
                <div class="ticket-tear-line"></div>
                
                <div class="ticket-barcode-wrap">
                    <div class="ticket-barcode"></div>
                    <span style="font-size: 0.75rem; color: var(--text-muted); font-family: monospace;">
                        BOOKING ID: ${booking._id.toUpperCase()}
                    </span>
                </div>
            </div>
        </div>

        <div style="text-align: center; margin-top: 35px; display: flex; justify-content: center; gap: 15px;">
            <button class="btn btn-secondary" onclick="window.print()"><i class="fa-solid fa-print"></i> Print Ticket</button>
            <a href="#/" class="btn btn-primary"><i class="fa-solid fa-house"></i> Go to Home</a>
        </div>
    `;
}

// 5. Customer Bookings History View
async function renderBookingsHistory(container) {
    container.innerHTML = `<div class="spinner" style="margin: 100px auto;"></div>`;
    
    const res = await apiFetch('/api/bookings');
    if (res.error) {
        container.innerHTML = `<p class="danger">Failed to load booking history.</p>`;
        return;
    }
    
    const bookings = res.data || [];
    
    container.innerHTML = `
        <div class="section-header">
            <h3>My Bookings History</h3>
        </div>
        
        <div class="bookings-history-wrap">
            ${bookings.length === 0 ? `
                <div style="text-align: center; padding: 80px 0; background-color: var(--bg-card); border-radius: 16px; border: 1px dashed var(--border-color);">
                    <i class="fa-solid fa-receipt" style="font-size: 3rem; margin-bottom: 20px; color: var(--text-muted);"></i>
                    <p style="color: var(--text-muted);">You have not booked any tickets yet.</p>
                    <a href="#/" class="btn btn-primary" style="margin-top: 20px;">Browse Movies</a>
                </div>
            ` : bookings.map(b => {
                const show = b.show || {};
                const movie = show.movie || {};
                const statusClass = b.status.toLowerCase() === 'confirmed' ? 'confirmed' : 'cancelled';
                
                return `
                    <div class="booking-item-card">
                        <div class="booking-item-info">
                            <h4>${movie.title || 'Movie'}</h4>
                            <div class="booking-item-meta">
                                <span><i class="fa-solid fa-location-dot"></i> ${show.theatre ? show.theatre.theatreName : 'Cinema'}</span>
                                <span><i class="fa-regular fa-clock"></i> ${show.showDate} at ${show.showTime}</span>
                                <span><i class="fa-solid fa-chair"></i> Seats: ${b.seats.join(', ')}</span>
                                <span>Total Paid: ₹${b.totalAmount}</span>
                            </div>
                            <span class="booking-badge ${statusClass}">${b.status}</span>
                        </div>
                        
                        <div style="display: flex; gap: 12px; align-items: center;">
                            <a href="#/ticket/${b._id}" class="btn btn-secondary btn-sm"><i class="fa-solid fa-ticket"></i> View Ticket</a>
                            ${b.status === 'Confirmed' ? `
                                <button class="btn btn-danger btn-sm" onclick="cancelTicketBooking('${b._id}')">Cancel Booking</button>
                            ` : ''}
                        </div>
                    </div>
                `;
            }).join('')}
        </div>
    `;
}

window.cancelTicketBooking = async function(bookingId) {
    if (!confirm('Are you sure you want to cancel this booking?')) return;
    
    showToast('Cancelling booking...', 'info');
    const res = await apiFetch(`/api/bookings/${bookingId}`, {
        method: 'DELETE'
    });
    
    if (res.error) {
        showToast(res.error, 'danger');
    } else {
        showToast('Booking cancelled successfully', 'success');
        await router();
    }
};

// 6. User Login View
function renderLogin(container) {
    container.innerHTML = `
        <div class="auth-container">
            <div class="auth-header">
                <i class="fa-solid fa-ticket-simple"></i>
                <h3>Sign In to CinePass</h3>
            </div>
            
            <form id="login-auth-form" onsubmit="submitLogin(event)">
                <div class="form-group">
                    <label>Email Address</label>
                    <input type="email" id="login-email" required placeholder="Enter your email address">
                </div>
                <div class="form-group">
                    <label>Password</label>
                    <input type="password" id="login-password" required placeholder="Enter your password">
                </div>
                
                <button type="submit" class="btn btn-primary" style="width: 100%; margin-top: 15px;">Login</button>
            </form>
            
            <div class="auth-footer">
                <p>New to CinePass? <a href="#/register">Register Now</a></p>
            </div>
        </div>
    `;
}

window.submitLogin = async function(event) {
    event.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    
    const res = await apiFetch('/api/login', {
        method: 'POST',
        body: { email, password }
    });
    
    if (res.error) {
        showToast(res.error, 'danger');
    } else {
        state.user = res.data;
        updateHeaderAuth(true);
        showToast(`Welcome back, ${state.user.name}!`, 'success');
        
        if (state.user.role === 'admin') {
            window.location.hash = '#/admin/dashboard';
        } else {
            window.location.hash = '#/';
        }
    }
};

// 7. User Registration View
function renderRegister(container) {
    container.innerHTML = `
        <div class="auth-container">
            <div class="auth-header">
                <i class="fa-solid fa-ticket-simple"></i>
                <h3>Join CinePass Portal</h3>
            </div>
            
            <form id="register-auth-form" onsubmit="submitRegister(event)">
                <div class="form-group">
                    <label>Full Name</label>
                    <input type="text" id="reg-name" required placeholder="Enter your full name">
                </div>
                <div class="form-group">
                    <label>Email Address</label>
                    <input type="email" id="reg-email" required placeholder="Enter email address">
                </div>
                <div class="form-group">
                    <label>Phone Number</label>
                    <input type="tel" id="reg-phone" placeholder="Enter contact phone">
                </div>
                <div class="form-group">
                    <label>Password</label>
                    <input type="password" id="reg-password" required placeholder="Create secure password">
                </div>
                
                <!-- Role selector for testing ease -->
                <div class="form-group">
                    <label>Role</label>
                    <div class="role-selector">
                        <div class="role-option">
                            <input type="radio" name="reg-role" value="customer" checked id="role-cust">
                            <label for="role-cust" class="role-label">Customer</label>
                        </div>
                        <div class="role-option">
                            <input type="radio" name="reg-role" value="admin" id="role-admin">
                            <label for="role-admin" class="role-label">Admin</label>
                        </div>
                    </div>
                </div>
                
                <button type="submit" class="btn btn-primary" style="width: 100%; margin-top: 25px;">Register</button>
            </form>
            
            <div class="auth-footer">
                <p>Already registered? <a href="#/login">Login here</a></p>
            </div>
        </div>
    `;
}

window.submitRegister = async function(event) {
    event.preventDefault();
    const name = document.getElementById('reg-name').value;
    const email = document.getElementById('reg-email').value;
    const phone = document.getElementById('reg-phone').value;
    const password = document.getElementById('reg-password').value;
    const role = document.querySelector('input[name="reg-role"]:checked').value;
    
    const res = await apiFetch('/api/register', {
        method: 'POST',
        body: { name, email, phone, password, role }
    });
    
    if (res.error) {
        showToast(res.error, 'danger');
    } else {
        state.user = res.data;
        updateHeaderAuth(true);
        showToast('Account registered successfully!', 'success');
        
        if (state.user.role === 'admin') {
            window.location.hash = '#/admin/dashboard';
        } else {
            window.location.hash = '#/';
        }
    }
};

// 8. User Profile View
function renderProfile(container) {
    if (!state.user) {
        window.location.hash = '#/login';
        return;
    }
    
    container.innerHTML = `
        <div class="auth-container" style="max-width: 550px;">
            <div class="auth-header">
                <i class="fa-solid fa-user-gear"></i>
                <h3>Manage Profile Settings</h3>
            </div>
            
            <form id="profile-update-form" onsubmit="submitProfileUpdate(event)">
                <div class="form-group">
                    <label>Full Name</label>
                    <input type="text" id="prof-name" value="${state.user.name}" required>
                </div>
                <div class="form-group">
                    <label>Email Address</label>
                    <input type="email" id="prof-email" value="${state.user.email}" required>
                </div>
                <div class="form-group">
                    <label>Phone Number</label>
                    <input type="tel" id="prof-phone" value="${state.user.phone || ''}">
                </div>
                <div class="form-group">
                    <label>Change Password (Fill only if changing)</label>
                    <input type="password" id="prof-password" placeholder="Enter new password">
                </div>
                
                <button type="submit" class="btn btn-primary" style="width: 100%; margin-top: 15px;">Update Profile</button>
            </form>
        </div>
    `;
}

window.submitProfileUpdate = async function(event) {
    event.preventDefault();
    const name = document.getElementById('prof-name').value;
    const email = document.getElementById('prof-email').value;
    const phone = document.getElementById('prof-phone').value;
    const password = document.getElementById('prof-password').value;
    
    const body = { name, email, phone };
    if (password) body.password = password;
    
    showToast('Updating profile data...', 'info');
    const res = await apiFetch('/api/profile', {
        method: 'PUT',
        body
    });
    
    if (res.error) {
        showToast(res.error, 'danger');
    } else {
        state.user = res.data;
        updateHeaderAuth(true);
        showToast('Profile updated successfully!', 'success');
    }
};

// --------------------------------------------------------------------------
// Admin Dashboard Control Portal
// --------------------------------------------------------------------------
async function renderAdminPortal(container, section) {
    container.innerHTML = `
        <div class="admin-layout-container">
            <!-- Sidebar -->
            <div class="admin-sidebar">
                <div class="admin-sidebar-menu">
                    <div class="admin-sidebar-item ${section === 'dashboard' ? 'active' : ''}" onclick="window.location.hash = '#/admin/dashboard'">
                        <i class="fa-solid fa-chart-pie"></i> Overview Stats
                    </div>
                    <div class="admin-sidebar-item ${section === 'movies' ? 'active' : ''}" onclick="window.location.hash = '#/admin/movies'">
                        <i class="fa-solid fa-film"></i> Manage Movies
                    </div>
                    <div class="admin-sidebar-item ${section === 'theatres' ? 'active' : ''}" onclick="window.location.hash = '#/admin/theatres'">
                        <i class="fa-solid fa-city"></i> Theatres & Screens
                    </div>
                    <div class="admin-sidebar-item ${section === 'shows' ? 'active' : ''}" onclick="window.location.hash = '#/admin/shows'">
                        <i class="fa-solid fa-calendar-days"></i> Manage Shows
                    </div>
                    <div class="admin-sidebar-item ${section === 'bookings' ? 'active' : ''}" onclick="window.location.hash = '#/admin/bookings'">
                        <i class="fa-solid fa-receipt"></i> Bookings List
                    </div>
                    <div class="admin-sidebar-item ${section === 'users' ? 'active' : ''}" onclick="window.location.hash = '#/admin/users'">
                        <i class="fa-solid fa-users-cog"></i> User Management
                    </div>
                </div>
            </div>
            
            <!-- Panel Content Area -->
            <div class="admin-main-panel" id="admin-main-panel-content">
                <div class="spinner" style="margin: 50px auto;"></div>
            </div>
        </div>
    `;
    
    const panel = document.getElementById('admin-main-panel-content');
    if (!panel) return;
    
    if (section === 'dashboard') {
        await loadAdminDashboard(panel);
    } else if (section === 'movies') {
        await loadAdminMovies(panel);
    } else if (section === 'theatres') {
        await loadAdminTheatres(panel);
    } else if (section === 'shows') {
        await loadAdminShows(panel);
    } else if (section === 'bookings') {
        await loadAdminBookings(panel);
    } else if (section === 'users') {
        await loadAdminUsers(panel);
    }
}

// 8.1 Admin Stats Overview
async function loadAdminDashboard(panel) {
    const res = await apiFetch('/api/dashboard');
    if (res.error) {
        panel.innerHTML = `<p class="danger">Failed to load statistics report.</p>`;
        return;
    }
    
    const stats = res.data;
    
    panel.innerHTML = `
        <h2 style="font-family: var(--font-heading); margin-bottom: 25px;">Dashboard Overview</h2>
        
        <!-- Grid Widgets -->
        <div class="metrics-row">
            <div class="metric-card">
                <div class="metric-lbl">Total Movies</div>
                <div class="metric-val">${stats.totalMovies}</div>
            </div>
            <div class="metric-card">
                <div class="metric-lbl">Total Theatres</div>
                <div class="metric-val">${stats.totalTheatres}</div>
            </div>
            <div class="metric-card">
                <div class="metric-lbl">Total Bookings</div>
                <div class="metric-val">${stats.totalBookings}</div>
            </div>
            <div class="metric-card">
                <div class="metric-lbl">Customers Registered</div>
                <div class="metric-val">${stats.totalUsers}</div>
            </div>
            <div class="metric-card revenue">
                <div class="metric-lbl">Today's Revenue</div>
                <div class="metric-val">₹${stats.todayRevenue}</div>
            </div>
            <div class="metric-card revenue">
                <div class="metric-lbl">Monthly Revenue</div>
                <div class="metric-val">₹${stats.monthlyRevenue}</div>
            </div>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 30px; margin-top: 30px;">
            <!-- Top Movies list -->
            <div class="theatre-list-container" style="background: rgba(255,255,255,0.01);">
                <h4 style="margin-bottom: 15px; font-family: var(--font-heading);">Top Movies (Ticket Sales)</h4>
                <div id="dashboard-top-movies-list">Loading...</div>
            </div>
            <!-- Daily Bookings stats -->
            <div class="theatre-list-container" style="background: rgba(255,255,255,0.01);">
                <h4 style="margin-bottom: 15px; font-family: var(--font-heading);">Bookings Status Overview</h4>
                <div id="dashboard-bookings-breakdown">Loading...</div>
            </div>
        </div>
    `;
    
    // Asynchronously fetch extra statistics details
    loadExtraDashboardStats();
}

async function loadExtraDashboardStats() {
    const moviesRes = await apiFetch('/api/dashboard/top-movies');
    const bookingsRes = await apiFetch('/api/dashboard/bookings');
    
    const topMoviesList = document.getElementById('dashboard-top-movies-list');
    const bookingsBreakdown = document.getElementById('dashboard-bookings-breakdown');
    
    if (topMoviesList && moviesRes.data) {
        if (moviesRes.data.length === 0) {
            topMoviesList.innerHTML = `<p style="color: var(--text-muted);">No tickets sold yet.</p>`;
        } else {
            topMoviesList.innerHTML = `
                <table class="admin-data-table" style="font-size: 0.85rem;">
                    <thead>
                        <tr>
                            <th>Movie</th>
                            <th>Tickets Sold</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${moviesRes.data.map(item => `
                            <tr>
                                <td><strong>${item.movie}</strong></td>
                                <td>${item.ticketsSold} tickets</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            `;
        }
    }
    
    if (bookingsBreakdown && bookingsRes.data) {
        bookingsBreakdown.innerHTML = `
            <div style="display: flex; flex-direction: column; gap: 15px; margin-top: 10px;">
                ${bookingsRes.data.map(item => `
                    <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px; background-color: rgba(255,255,255,0.02); border-radius: 8px;">
                        <span>Status: <strong>${item.status}</strong></span>
                        <span class="badge ${item.status === 'Confirmed' ? 'confirmed' : 'cancelled'}" style="padding: 4px 10px; background-color: rgba(255,255,255,0.05); border-radius: 12px; font-size: 0.8rem;">
                            ${item.count} bookings
                        </span>
                    </div>
                `).join('')}
            </div>
        `;
    }
}

// 8.2 Admin Movie Management (CRUD)
async function loadAdminMovies(panel) {
    panel.innerHTML = `<div class="spinner" style="margin: 50px auto;"></div>`;
    const res = await apiFetch('/api/movies');
    if (res.error) {
        panel.innerHTML = `<p class="danger">Failed to load movies data.</p>`;
        return;
    }
    
    state.movies = res.data;
    
    panel.innerHTML = `
        <div class="admin-table-controls">
            <h3 style="font-family: var(--font-heading);">Manage Movie Database</h3>
            <button class="btn btn-primary btn-sm" onclick="showAddMovieForm()"><i class="fa-solid fa-plus"></i> Add Movie</button>
        </div>
        
        <div class="table-responsive">
            <table class="admin-data-table">
                <thead>
                    <tr>
                        <th>Title</th>
                        <th>Genre</th>
                        <th>Language</th>
                        <th>Duration</th>
                        <th>Rating</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${state.movies.map(m => `
                        <tr>
                            <td><strong>${m.title}</strong></td>
                            <td>${m.genre}</td>
                            <td>${m.language}</td>
                            <td>${m.duration}</td>
                            <td><i class="fa-solid fa-star" style="color: var(--primary);"></i> ${m.rating}</td>
                            <td class="admin-actions">
                                <button class="action-icon-btn edit-btn" title="Edit Movie" onclick="showEditMovieForm('${m._id}')"><i class="fa-solid fa-edit"></i></button>
                                <button class="action-icon-btn delete-btn" title="Delete Movie" onclick="deleteMovie('${m._id}')"><i class="fa-solid fa-trash-can"></i></button>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
}

window.showAddMovieForm = function() {
    openModal(`
        <h3 class="modal-title">Add New Movie</h3>
        <form onsubmit="submitAddMovie(event)">
            <div class="form-group">
                <label>Title</label>
                <input type="text" id="add-m-title" required placeholder="Movie title">
            </div>
            <div class="form-group">
                <label>Genre</label>
                <input type="text" id="add-m-genre" placeholder="e.g. Action, Sci-Fi">
            </div>
            <div class="form-group">
                <label>Language</label>
                <input type="text" id="add-m-language" placeholder="e.g. Telugu, English">
            </div>
            <div class="form-group">
                <label>Duration</label>
                <input type="text" id="add-m-duration" placeholder="e.g. 2h 30m">
            </div>
            <div class="form-group">
                <label>Rating</label>
                <input type="text" id="add-m-rating" placeholder="e.g. 8.5">
            </div>
            <div class="form-group">
                <label>Poster Image URL</label>
                <input type="url" id="add-m-poster" placeholder="Image URL">
            </div>
            <div class="form-group">
                <label>Banner Backdrop URL</label>
                <input type="url" id="add-m-banner" placeholder="Backdrop URL">
            </div>
            <div class="form-group">
                <label>Trailer (YouTube Embed Link)</label>
                <input type="url" id="add-m-trailer" placeholder="Embed URL">
            </div>
            <div class="form-group">
                <label>Description</label>
                <textarea id="add-m-desc" rows="3" style="width: 100%; background-color: rgba(255,255,255,0.04); border: 1px solid var(--border-color); border-radius: 8px; color: white; padding: 10px;"></textarea>
            </div>
            <button type="submit" class="btn btn-primary" style="width: 100%; margin-top: 15px;">Save Movie</button>
        </form>
    `);
};

window.submitAddMovie = async function(event) {
    event.preventDefault();
    const payload = {
        title: document.getElementById('add-m-title').value,
        genre: document.getElementById('add-m-genre').value,
        language: document.getElementById('add-m-language').value,
        duration: document.getElementById('add-m-duration').value,
        rating: document.getElementById('add-m-rating').value,
        poster: document.getElementById('add-m-poster').value,
        banner: document.getElementById('add-m-banner').value,
        trailer: document.getElementById('add-m-trailer').value,
        description: document.getElementById('add-m-desc').value
    };
    
    showToast('Saving movie entry...', 'info');
    const res = await apiFetch('/api/movies', {
        method: 'POST',
        body: payload
    });
    
    if (res.error) {
        showToast(res.error, 'danger');
    } else {
        showToast('Movie entry created!', 'success');
        closeModal();
        await router();
    }
};

window.showEditMovieForm = function(movieId) {
    const movie = state.movies.find(m => m._id === movieId);
    if (!movie) return;
    
    openModal(`
        <h3 class="modal-title">Edit Movie Entry</h3>
        <form onsubmit="submitEditMovie(event, '${movieId}')">
            <div class="form-group">
                <label>Title</label>
                <input type="text" id="edit-m-title" value="${movie.title}" required>
            </div>
            <div class="form-group">
                <label>Genre</label>
                <input type="text" id="edit-m-genre" value="${movie.genre}">
            </div>
            <div class="form-group">
                <label>Language</label>
                <input type="text" id="edit-m-language" value="${movie.language}">
            </div>
            <div class="form-group">
                <label>Duration</label>
                <input type="text" id="edit-m-duration" value="${movie.duration}">
            </div>
            <div class="form-group">
                <label>Rating</label>
                <input type="text" id="edit-m-rating" value="${movie.rating}">
            </div>
            <div class="form-group">
                <label>Poster Image URL</label>
                <input type="url" id="edit-m-poster" value="${movie.poster || ''}">
            </div>
            <div class="form-group">
                <label>Banner Backdrop URL</label>
                <input type="url" id="edit-m-banner" value="${movie.banner || ''}">
            </div>
            <div class="form-group">
                <label>Trailer (YouTube Embed Link)</label>
                <input type="url" id="edit-m-trailer" value="${movie.trailer || ''}">
            </div>
            <div class="form-group">
                <label>Description</label>
                <textarea id="edit-m-desc" rows="3" style="width: 100%; background-color: rgba(255,255,255,0.04); border: 1px solid var(--border-color); border-radius: 8px; color: white; padding: 10px;">${movie.description || ''}</textarea>
            </div>
            <button type="submit" class="btn btn-primary" style="width: 100%; margin-top: 15px;">Update Movie</button>
        </form>
    `);
};

window.submitEditMovie = async function(event, movieId) {
    event.preventDefault();
    const payload = {
        title: document.getElementById('edit-m-title').value,
        genre: document.getElementById('edit-m-genre').value,
        language: document.getElementById('edit-m-language').value,
        duration: document.getElementById('edit-m-duration').value,
        rating: document.getElementById('edit-m-rating').value,
        poster: document.getElementById('edit-m-poster').value,
        banner: document.getElementById('edit-m-banner').value,
        trailer: document.getElementById('edit-m-trailer').value,
        description: document.getElementById('edit-m-desc').value
    };
    
    showToast('Updating movie details...', 'info');
    const res = await apiFetch(`/api/movies/${movieId}`, {
        method: 'PUT',
        body: payload
    });
    
    if (res.error) {
        showToast(res.error, 'danger');
    } else {
        showToast('Movie details updated!', 'success');
        closeModal();
        await router();
    }
};

window.deleteMovie = async function(movieId) {
    if (!confirm('Are you sure you want to delete this movie? This will also remove all associated shows!')) return;
    
    showToast('Deleting movie record...', 'info');
    const res = await apiFetch(`/api/movies/${movieId}`, {
        method: 'DELETE'
    });
    
    if (res.error) {
        showToast(res.error, 'danger');
    } else {
        showToast('Movie deleted successfully', 'success');
        await router();
    }
};

// 8.3 Admin Theatre & Screen Management
async function loadAdminTheatres(panel) {
    panel.innerHTML = `<div class="spinner" style="margin: 50px auto;"></div>`;
    const res = await apiFetch('/api/theatres');
    if (res.error) {
        panel.innerHTML = `<p class="danger">Failed to load theatres.</p>`;
        return;
    }
    
    state.theatres = res.data;
    
    panel.innerHTML = `
        <div class="admin-table-controls">
            <h3 style="font-family: var(--font-heading);">Theatres & Screens Database</h3>
            <button class="btn btn-primary btn-sm" onclick="showAddTheatreForm()"><i class="fa-solid fa-plus"></i> Add Theatre</button>
        </div>
        
        <div class="table-responsive">
            <table class="admin-data-table">
                <thead>
                    <tr>
                        <th>Theatre Name</th>
                        <th>City</th>
                        <th>Address</th>
                        <th>Screens count</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${state.theatres.map(th => `
                        <tr>
                            <td><strong>${th.theatreName}</strong></td>
                            <td>${th.city}</td>
                            <td>${th.address}</td>
                            <td><span style="padding: 2px 8px; border-radius: 4px; background: rgba(255,255,255,0.06); font-weight: 600;">${th.screens} Screens</span></td>
                            <td class="admin-actions">
                                <button class="action-icon-btn edit-btn" title="Edit Theatre" onclick="showEditTheatreForm('${th._id}')"><i class="fa-solid fa-edit"></i></button>
                                <button class="action-icon-btn delete-btn" title="Delete Theatre" onclick="deleteTheatre('${th._id}')"><i class="fa-solid fa-trash-can"></i></button>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
}

window.showAddTheatreForm = function() {
    openModal(`
        <h3 class="modal-title">Add New Theatre</h3>
        <form onsubmit="submitAddTheatre(event)">
            <div class="form-group">
                <label>Theatre Name</label>
                <input type="text" id="add-th-name" required placeholder="e.g. IMAX Cinemas">
            </div>
            <div class="form-group">
                <label>City</label>
                <input type="text" id="add-th-city" placeholder="e.g. Hyderabad">
            </div>
            <div class="form-group">
                <label>Address</label>
                <input type="text" id="add-th-address" placeholder="Full address details">
            </div>
            <div class="form-group">
                <label>Screens Count</label>
                <input type="number" id="add-th-screens" min="1" max="10" value="4">
            </div>
            <button type="submit" class="btn btn-primary" style="width: 100%; margin-top: 15px;">Save Theatre</button>
        </form>
    `);
};

window.submitAddTheatre = async function(event) {
    event.preventDefault();
    const payload = {
        theatreName: document.getElementById('add-th-name').value,
        city: document.getElementById('add-th-city').value,
        address: document.getElementById('add-th-address').value,
        screens: parseInt(document.getElementById('add-th-screens').value)
    };
    
    showToast('Saving theatre setup...', 'info');
    const res = await apiFetch('/api/theatres', {
        method: 'POST',
        body: payload
    });
    
    if (res.error) {
        showToast(res.error, 'danger');
    } else {
        showToast('Theatre registered successfully!', 'success');
        closeModal();
        await router();
    }
};

window.showEditTheatreForm = function(theatreId) {
    const th = state.theatres.find(t => t._id === theatreId);
    if (!th) return;
    
    openModal(`
        <h3 class="modal-title">Edit Theatre Details</h3>
        <form onsubmit="submitEditTheatre(event, '${theatreId}')">
            <div class="form-group">
                <label>Theatre Name</label>
                <input type="text" id="edit-th-name" value="${th.theatreName}" required>
            </div>
            <div class="form-group">
                <label>City</label>
                <input type="text" id="edit-th-city" value="${th.city}">
            </div>
            <div class="form-group">
                <label>Address</label>
                <input type="text" id="edit-th-address" value="${th.address}">
            </div>
            <div class="form-group">
                <label>Screens Count</label>
                <input type="number" id="edit-th-screens" min="1" max="10" value="${th.screens}">
            </div>
            <button type="submit" class="btn btn-primary" style="width: 100%; margin-top: 15px;">Update Theatre</button>
        </form>
    `);
};

window.submitEditTheatre = async function(event, theatreId) {
    event.preventDefault();
    const payload = {
        theatreName: document.getElementById('edit-th-name').value,
        city: document.getElementById('edit-th-city').value,
        address: document.getElementById('edit-th-address').value,
        screens: parseInt(document.getElementById('edit-th-screens').value)
    };
    
    showToast('Updating theatre...', 'info');
    const res = await apiFetch(`/api/theatres/${theatreId}`, {
        method: 'PUT',
        body: payload
    });
    
    if (res.error) {
        showToast(res.error, 'danger');
    } else {
        showToast('Theatre details updated!', 'success');
        closeModal();
        await router();
    }
};

window.deleteTheatre = async function(theatreId) {
    if (!confirm('Are you sure you want to delete this theatre? This will delete all screens and shows associated!')) return;
    
    showToast('Removing theatre from database...', 'info');
    const res = await apiFetch(`/api/theatres/${theatreId}`, {
        method: 'DELETE'
    });
    
    if (res.error) {
        showToast(res.error, 'danger');
    } else {
        showToast('Theatre deleted successfully', 'success');
        await router();
    }
};

// 8.4 Admin Show Schedules Management
async function loadAdminShows(panel) {
    panel.innerHTML = `<div class="spinner" style="margin: 50px auto;"></div>`;
    
    const showsRes = await apiFetch('/api/shows');
    const moviesRes = await apiFetch('/api/movies');
    const theatresRes = await apiFetch('/api/theatres');
    const screensRes = await apiFetch('/api/screens');
    
    if (showsRes.error) {
        panel.innerHTML = `<p class="danger">Failed to load shows schedules.</p>`;
        return;
    }
    
    state.shows = showsRes.data || [];
    state.movies = moviesRes.data || [];
    state.theatres = theatresRes.data || [];
    state.screens = screensRes.data || [];
    
    panel.innerHTML = `
        <div class="admin-table-controls">
            <h3 style="font-family: var(--font-heading);">Movie Shows Timings</h3>
            <button class="btn btn-primary btn-sm" onclick="showAddShowForm()"><i class="fa-solid fa-plus"></i> Create Show</button>
        </div>
        
        <div class="table-responsive">
            <table class="admin-data-table">
                <thead>
                    <tr>
                        <th>Movie</th>
                        <th>Theatre</th>
                        <th>Screen</th>
                        <th>Date & Time</th>
                        <th>Price</th>
                        <th>Status</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${state.shows.map(sh => {
                        const movieTitle = sh.movie ? sh.movie.title : 'Deleted Movie';
                        const theatreName = sh.theatre ? sh.theatre.theatreName : 'Deleted Theatre';
                        const screenName = sh.screen ? sh.screen.screenName : 'N/A';
                        
                        return `
                            <tr>
                                <td><strong>${movieTitle}</strong></td>
                                <td>${theatreName}</td>
                                <td>${screenName}</td>
                                <td>${sh.showDate} • ${sh.showTime}</td>
                                <td>₹${sh.ticketPrice}</td>
                                <td>
                                    <span class="booking-badge ${sh.status === 'Enabled' ? 'confirmed' : 'cancelled'}" style="font-size: 0.75rem;">
                                        ${sh.status || 'Enabled'}
                                    </span>
                                </td>
                                <td class="admin-actions">
                                    <button class="action-icon-btn edit-btn" title="Toggle Enable/Disable" onclick="toggleShowStatus('${sh._id}')"><i class="fa-solid fa-toggle-on"></i></button>
                                    <button class="action-icon-btn delete-btn" title="Delete Show" onclick="deleteShow('${sh._id}')"><i class="fa-solid fa-trash-can"></i></button>
                                </td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        </div>
    `;
}

window.showAddShowForm = function() {
    if (state.movies.length === 0 || state.theatres.length === 0) {
        showToast('Please add movies and theatres before scheduling shows', 'danger');
        return;
    }
    
    openModal(`
        <h3 class="modal-title">Create Show Timing</h3>
        <form onsubmit="submitAddShow(event)">
            <div class="form-group">
                <label>Select Movie</label>
                <select id="add-sh-movie" required>
                    ${state.movies.map(m => `<option value="${m._id}">${m.title} (${m.language})</option>`).join('')}
                </select>
            </div>
            <div class="form-group">
                <label>Select Theatre</label>
                <select id="add-sh-theatre" required onchange="handleTheatreChangeForShow(this.value)">
                    ${state.theatres.map(t => `<option value="${t._id}">${t.theatreName} (${t.city})</option>`).join('')}
                </select>
            </div>
            <div class="form-group">
                <label>Select Screen</label>
                <select id="add-sh-screen" required>
                    <!-- Injected dynamically in JS -->
                </select>
            </div>
            <div class="form-group">
                <label>Show Date</label>
                <input type="date" id="add-sh-date" required value="2026-07-15">
            </div>
            <div class="form-group">
                <label>Show Time</label>
                <input type="text" id="add-sh-time" required placeholder="e.g. 10:00 AM">
            </div>
            <div class="form-group">
                <label>Ticket Price (₹)</label>
                <input type="number" id="add-sh-price" min="50" max="1000" value="250">
            </div>
            <button type="submit" class="btn btn-primary" style="width: 100%; margin-top: 15px;">Create Show</button>
        </form>
    `);
    
    // Trigger initial screen loader
    if (state.theatres.length > 0) {
        handleTheatreChangeForShow(state.theatres[0]._id);
    }
};

window.handleTheatreChangeForShow = function(theatreId) {
    const screenSelect = document.getElementById('add-sh-screen');
    if (!screenSelect) return;
    
    // Filter screens for this theatre
    const filteredScreens = state.screens.filter(scr => scr.theatreId === theatreId);
    
    screenSelect.innerHTML = filteredScreens.map(scr => `
        <option value="${scr._id}">${scr.screenName} (${scr.totalSeats} seats)</option>
    `).join('');
};

window.submitAddShow = async function(event) {
    event.preventDefault();
    const payload = {
        movieId: document.getElementById('add-sh-movie').value,
        theatreId: document.getElementById('add-sh-theatre').value,
        screenId: document.getElementById('add-sh-screen').value,
        showDate: document.getElementById('add-sh-date').value,
        showTime: document.getElementById('add-sh-time').value,
        ticketPrice: parseFloat(document.getElementById('add-sh-price').value),
        status: 'Enabled'
    };
    
    showToast('Scheduling show...', 'info');
    const res = await apiFetch('/api/shows', {
        method: 'POST',
        body: payload
    });
    
    if (res.error) {
        showToast(res.error, 'danger');
    } else {
        showToast('Show scheduled successfully!', 'success');
        closeModal();
        await router();
    }
};

window.toggleShowStatus = async function(showId) {
    const show = state.shows.find(sh => sh._id === showId);
    if (!show) return;
    
    const newStatus = show.status === 'Enabled' ? 'Disabled' : 'Enabled';
    showToast('Updating show status...', 'info');
    
    const res = await apiFetch(`/api/shows/${showId}`, {
        method: 'PUT',
        body: { status: newStatus }
    });
    
    if (res.error) {
        showToast(res.error, 'danger');
    } else {
        showToast(`Show has been ${newStatus.toLowerCase()}!`, 'success');
        await router();
    }
};

window.deleteShow = async function(showId) {
    if (!confirm('Are you sure you want to delete this show? This will cancel all bookings for it!')) return;
    
    showToast('Removing show...', 'info');
    const res = await apiFetch(`/api/shows/${showId}`, {
        method: 'DELETE'
    });
    
    if (res.error) {
        showToast(res.error, 'danger');
    } else {
        showToast('Show deleted successfully', 'success');
        await router();
    }
};

// 8.5 Admin Bookings Control List
async function loadAdminBookings(panel) {
    panel.innerHTML = `<div class="spinner" style="margin: 50px auto;"></div>`;
    const res = await apiFetch('/api/bookings');
    if (res.error) {
        panel.innerHTML = `<p class="danger">Failed to load bookings database.</p>`;
        return;
    }
    
    const bookings = res.data || [];
    
    panel.innerHTML = `
        <h3 style="font-family: var(--font-heading); margin-bottom: 20px;">All Ticket Bookings</h3>
        
        <div class="table-responsive">
            <table class="admin-data-table">
                <thead>
                    <tr>
                        <th>Booking ID</th>
                        <th>Customer</th>
                        <th>Movie Title</th>
                        <th>Show Time</th>
                        <th>Seats</th>
                        <th>Amount</th>
                        <th>Status</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${bookings.map(b => {
                        const custName = b.user ? b.user.name : 'Unknown User';
                        const show = b.show || {};
                        const movieTitle = show.movie ? show.movie.title : 'Movie';
                        
                        return `
                            <tr>
                                <td><span style="font-family: monospace; font-size: 0.8rem;">${b._id.substring(0, 8)}...</span></td>
                                <td><strong>${custName}</strong></td>
                                <td>${movieTitle}</td>
                                <td>${show.showDate} • ${show.showTime}</td>
                                <td><span style="color: var(--primary); font-weight:600;">${b.seats.join(', ')}</span></td>
                                <td>₹${b.totalAmount}</td>
                                <td>
                                    <span class="booking-badge ${b.status.toLowerCase() === 'confirmed' ? 'confirmed' : 'cancelled'}" style="font-size: 0.75rem;">
                                        ${b.status}
                                    </span>
                                </td>
                                <td>
                                    ${b.status === 'Confirmed' ? `
                                        <button class="btn btn-danger btn-sm" style="font-size:0.75rem; padding: 4px 10px;" onclick="cancelBookingByAdmin('${b._id}')">Cancel</button>
                                    ` : '<span style="color:var(--text-muted); font-size:0.8rem;">No Actions</span>'}
                                </td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        </div>
    `;
}

window.cancelBookingByAdmin = async function(bookingId) {
    if (!confirm('Are you sure you want to cancel this booking? This action is irreversible.')) return;
    
    showToast('Cancelling booking...', 'info');
    const res = await apiFetch(`/api/bookings/${bookingId}`, {
        method: 'DELETE'
    });
    
    if (res.error) {
        showToast(res.error, 'danger');
    } else {
        showToast('Booking cancelled and slot freed', 'success');
        await router();
    }
};

// 8.6 Admin User Management Panel
async function loadAdminUsers(panel) {
    panel.innerHTML = `<div class="spinner" style="margin: 50px auto;"></div>`;
    const res = await apiFetch('/api/users');
    if (res.error) {
        panel.innerHTML = `<p class="danger">Failed to load user accounts database.</p>`;
        return;
    }
    
    const users = res.data || [];
    
    panel.innerHTML = `
        <h3 style="font-family: var(--font-heading); margin-bottom: 20px;">System Users & Accounts</h3>
        
        <div class="table-responsive">
            <table class="admin-data-table">
                <thead>
                    <tr>
                        <th>User Name</th>
                        <th>Email Address</th>
                        <th>Phone</th>
                        <th>System Role</th>
                        <th>Account Status</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${users.map(u => {
                        const statusColor = u.status === 'Blocked' ? 'var(--danger)' : 'var(--success)';
                        
                        return `
                            <tr>
                                <td><strong>${u.name}</strong></td>
                                <td>${u.email}</td>
                                <td>${u.phone || 'N/A'}</td>
                                <td><span style="font-weight:600; text-transform: uppercase; font-size:0.75rem;">${u.role}</span></td>
                                <td>
                                    <span style="color: ${statusColor}; font-weight: 600;">
                                        <i class="fa-solid fa-circle" style="font-size: 0.6rem; margin-right: 4px;"></i> ${u.status || 'Active'}
                                    </span>
                                </td>
                                <td class="admin-actions">
                                    ${u.role !== 'admin' ? `
                                        ${u.status === 'Blocked' ? `
                                            <button class="action-icon-btn activate-btn" title="Unblock User" onclick="updateUserStatus('${u._id}', 'Active')"><i class="fa-solid fa-user-check"></i></button>
                                        ` : `
                                            <button class="action-icon-btn block-btn" title="Block User" onclick="updateUserStatus('${u._id}', 'Blocked')"><i class="fa-solid fa-user-slash"></i></button>
                                        `}
                                        <button class="action-icon-btn delete-btn" title="Delete User account" onclick="deleteUserAccount('${u._id}')"><i class="fa-solid fa-trash-can"></i></button>
                                    ` : '<span style="color: var(--text-muted); font-size:0.8rem;">Superuser Locked</span>'}
                                </td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        </div>
    `;
}

window.updateUserStatus = async function(userId, newStatus) {
    showToast(`Setting status to ${newStatus.toLowerCase()}...`, 'info');
    const res = await apiFetch(`/api/users/${userId}`, {
        method: 'PUT',
        body: { status: newStatus }
    });
    
    if (res.error) {
        showToast(res.error, 'danger');
    } else {
        showToast(`User status updated to ${newStatus}`, 'success');
        await router();
    }
};

window.deleteUserAccount = async function(userId) {
    if (!confirm('Are you sure you want to delete this user? All their bookings will also be deleted!')) return;
    
    showToast('Deleting account...', 'info');
    const res = await apiFetch(`/api/users/${userId}`, {
        method: 'DELETE'
    });
    
    if (res.error) {
        showToast(res.error, 'danger');
    } else {
        showToast('User account deleted successfully', 'success');
        await router();
    }
};

// --------------------------------------------------------------------------
// Modal Dialog System Helpers
// --------------------------------------------------------------------------
function openModal(contentHtml) {
    const modal = document.getElementById('modal-container');
    const inner = document.getElementById('modal-inner-content');
    if (modal && inner) {
        inner.innerHTML = contentHtml;
        modal.style.display = 'flex';
    }
}

window.closeModal = function() {
    const modal = document.getElementById('modal-container');
    if (modal) {
        modal.style.display = 'none';
        const inner = document.getElementById('modal-inner-content');
        if (inner) inner.innerHTML = '';
    }
};

// Close modal when clicking on background overlay
window.addEventListener('click', (e) => {
    const modal = document.getElementById('modal-container');
    const box = document.getElementById('modal-box');
    if (modal && box && e.target === modal) {
        closeModal();
    }
});
