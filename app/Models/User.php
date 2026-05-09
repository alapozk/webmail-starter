<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

#[Fillable([
    'name',
    'email',
    'password',
    'signature',
    'imap_host',
    'imap_port',
    'imap_username',
    'imap_password',
    'imap_use_ssl',
    'smtp_host',
    'smtp_port',
    'smtp_username',
    'smtp_password',
    'smtp_encryption',
])]
#[Hidden(['password', 'remember_token', 'imap_password', 'smtp_password'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'imap_password' => 'encrypted',
            'smtp_password' => 'encrypted',
            'imap_use_ssl' => 'boolean',
        ];
    }

    public function hasMailConfigured(): bool
    {
        return ! empty($this->imap_host)
            && ! empty($this->imap_username)
            && ! empty($this->imap_password);
    }
}
