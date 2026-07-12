from django.urls import path
from . import views

urlpatterns = [
    # Auth APIs
    path('register', views.register_view, name='register'),
    path('login', views.login_view, name='login'),
    path('logout', views.logout_view, name='logout'),
    path('profile', views.profile_view, name='profile'),

    # Movie APIs
    path('movies', views.movies_view, name='movies'),
    path('movies/search', views.movies_search_view, name='movies_search'),
    path('movies/genre/<str:genre>', views.movies_genre_view, name='movies_genre'),
    path('movies/language/<str:language>', views.movies_language_view, name='movies_language'),
    path('movies/<str:movie_id>', views.movie_detail_view, name='movie_detail'),

    # Theatre APIs
    path('theatres', views.theatres_view, name='theatres'),
    path('theatres/<str:theatre_id>', views.theatre_detail_view, name='theatre_detail'),

    # Screen APIs
    path('screens', views.screens_view, name='screens'),
    path('screens/<str:screen_id>', views.screen_detail_view, name='screen_detail'),

    # Show APIs
    path('shows', views.shows_view, name='shows'),
    path('shows/movie/<str:movie_id>', views.shows_by_movie_view, name='shows_by_movie'),
    path('shows/theatre/<str:theatre_id>', views.shows_by_theatre_view, name='shows_by_theatre'),
    path('shows/<str:show_id>', views.show_detail_view, name='show_detail'),

    # Seat APIs
    path('seats/book', views.book_seats_view, name='book_seats'),
    path('seats/<str:show_id>', views.seats_view, name='seats'),

    # Booking APIs
    path('bookings', views.bookings_view, name='bookings'),
    path('bookings/<str:booking_id>', views.booking_detail_view, name='booking_detail'),

    # Dashboard APIs
    path('dashboard', views.dashboard_view, name='dashboard'),
    path('dashboard/revenue', views.dashboard_revenue_view, name='dashboard_revenue'),
    path('dashboard/bookings', views.dashboard_bookings_view, name='dashboard_bookings'),
    path('dashboard/top-movies', views.dashboard_top_movies_view, name='dashboard_top_movies'),

    # User Management APIs
    path('users', views.get_all_users_view, name='get_all_users'),
    path('users/<str:user_id>', views.manage_users_view, name='manage_users'),
]
