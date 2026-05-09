<?php

use App\Http\Controllers\MailController;
use App\Http\Controllers\ProfileController;
use Illuminate\Foundation\Application;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/', function () {
    if (auth()->check()) {
        return redirect()->route('webmail.index');
    }

    return Inertia::render('Welcome', [
        'canLogin' => Route::has('login'),
        'canRegister' => Route::has('register'),
        'laravelVersion' => Application::VERSION,
        'phpVersion' => PHP_VERSION,
    ]);
});

Route::middleware(['auth'])->group(function () {
    Route::get('/webmail', [MailController::class, 'index'])->name('webmail.index');
    Route::get('/dashboard', fn () => redirect()->route('webmail.index'))->name('dashboard');

    // JSON API used by the Webmail React page
    Route::prefix('api/mail')->group(function () {
        Route::get('folders', [MailController::class, 'folders']);
        Route::get('messages', [MailController::class, 'messages']);
        Route::get('messages/{uid}', [MailController::class, 'show']);
        Route::patch('messages/{uid}', [MailController::class, 'update']);
        Route::delete('messages/{uid}', [MailController::class, 'destroy']);
        Route::post('messages/{uid}/move', [MailController::class, 'move']);
        Route::get('messages/{uid}/attachments/{index}', [MailController::class, 'attachment'])
            ->name('mail.attachment');
        Route::post('send', [MailController::class, 'send']);
        Route::post('settings', [MailController::class, 'settings'])->name('mail.settings');
    });

    Route::get('/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::patch('/profile', [ProfileController::class, 'update'])->name('profile.update');
    Route::delete('/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');
});

require __DIR__.'/auth.php';
