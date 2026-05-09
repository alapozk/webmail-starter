<?php

namespace App\Http\Controllers;

use App\Services\MailService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class MailController extends Controller
{
    public function __construct(private MailService $mail) {}

    public function index(): Response
    {
        $user = Auth::user();

        return Inertia::render('Webmail/Index', [
            'mailConfigured' => $user?->hasMailConfigured() ?? false,
        ]);
    }

    public function folders(): JsonResponse
    {
        $user = Auth::user();
        if (! $user || ! $user->hasMailConfigured()) {
            return response()->json(['message' => 'Mail not configured.'], 422);
        }

        try {
            $folders = $this->mail->listFolders($user);
        } catch (\Throwable $e) {
            return response()->json(['message' => $e->getMessage()], 502);
        }

        return response()->json(['folders' => $folders]);
    }

    public function messages(Request $request): JsonResponse
    {
        $user = Auth::user();
        if (! $user || ! $user->hasMailConfigured()) {
            return response()->json(['message' => 'Mail not configured.'], 422);
        }

        $folder = (string) $request->query('folder', 'INBOX');
        $page = max(1, (int) $request->query('page', 1));
        $perPage = max(1, min(100, (int) $request->query('per_page', 25)));
        $search = $request->query('search');

        try {
            $result = $this->mail->listMessages($user, $folder, $page, $perPage, is_string($search) ? $search : null);
        } catch (\Throwable $e) {
            return response()->json(['message' => $e->getMessage()], 502);
        }

        return response()->json($result);
    }

    public function show(Request $request, int $uid): JsonResponse
    {
        $user = Auth::user();
        if (! $user || ! $user->hasMailConfigured()) {
            return response()->json(['message' => 'Mail not configured.'], 422);
        }

        $folder = (string) $request->query('folder', 'INBOX');

        try {
            $msg = $this->mail->getMessage($user, $folder, $uid);
        } catch (\Throwable $e) {
            return response()->json(['message' => $e->getMessage()], 502);
        }

        if ($msg === null) {
            return response()->json(['message' => 'Message not found.'], 404);
        }

        return response()->json($msg);
    }

    public function update(Request $request, int $uid): JsonResponse
    {
        $user = Auth::user();
        if (! $user || ! $user->hasMailConfigured()) {
            return response()->json(['message' => 'Mail not configured.'], 422);
        }

        $folder = (string) $request->query('folder', 'INBOX');
        $data = $request->validate([
            'seen' => 'nullable|boolean',
            'flagged' => 'nullable|boolean',
        ]);

        try {
            $ok = $this->mail->setFlags(
                $user,
                $folder,
                $uid,
                array_key_exists('seen', $data) ? (bool) $data['seen'] : null,
                array_key_exists('flagged', $data) ? (bool) $data['flagged'] : null,
            );
        } catch (\Throwable $e) {
            return response()->json(['message' => $e->getMessage()], 502);
        }

        return response()->json(['ok' => $ok]);
    }

    public function destroy(Request $request, int $uid): JsonResponse
    {
        $user = Auth::user();
        if (! $user || ! $user->hasMailConfigured()) {
            return response()->json(['message' => 'Mail not configured.'], 422);
        }

        $folder = (string) $request->query('folder', 'INBOX');

        try {
            $ok = $this->mail->deleteMessage($user, $folder, $uid);
        } catch (\Throwable $e) {
            return response()->json(['message' => $e->getMessage()], 502);
        }

        return response()->json(['ok' => $ok]);
    }

    public function move(Request $request, int $uid): JsonResponse
    {
        $user = Auth::user();
        if (! $user || ! $user->hasMailConfigured()) {
            return response()->json(['message' => 'Mail not configured.'], 422);
        }

        $folder = (string) $request->query('folder', 'INBOX');
        $data = $request->validate([
            'dest' => 'required|string',
        ]);

        try {
            $ok = $this->mail->moveMessage($user, $folder, $uid, (string) $data['dest']);
        } catch (\Throwable $e) {
            return response()->json(['message' => $e->getMessage()], 502);
        }

        return response()->json(['ok' => $ok]);
    }

    public function attachment(Request $request, int $uid, int $index): StreamedResponse|JsonResponse
    {
        $user = Auth::user();
        if (! $user || ! $user->hasMailConfigured()) {
            return response()->json(['message' => 'Mail not configured.'], 422);
        }

        $folder = (string) $request->query('folder', 'INBOX');

        try {
            $att = $this->mail->getAttachment($user, $folder, $uid, $index);
        } catch (\Throwable $e) {
            return response()->json(['message' => $e->getMessage()], 502);
        }

        if ($att === null) {
            return response()->json(['message' => 'Attachment not found.'], 404);
        }

        return response()->streamDownload(
            fn () => print($att['content']),
            $att['filename'],
            ['Content-Type' => $att['mime']],
        );
    }

    public function send(Request $request): JsonResponse
    {
        $user = Auth::user();
        if (! $user || empty($user->smtp_host)) {
            return response()->json(['message' => 'SMTP not configured.'], 422);
        }

        $data = $request->validate([
            'to' => 'required|array|min:1',
            'to.*' => 'required|email',
            'cc' => 'nullable|array',
            'cc.*' => 'email',
            'bcc' => 'nullable|array',
            'bcc.*' => 'email',
            'subject' => 'required|string|max:255',
            'body' => 'required|string',
        ]);

        try {
            $this->mail->sendMail(
                $user,
                $data['to'],
                $data['cc'] ?? [],
                $data['bcc'] ?? [],
                (string) $data['subject'],
                (string) $data['body'],
            );
        } catch (\Throwable $e) {
            return response()->json(['message' => $e->getMessage()], 502);
        }

        return response()->json(['ok' => true]);
    }

    public function settings(Request $request): JsonResponse
    {
        $user = Auth::user();
        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $data = $request->validate([
            'signature' => 'nullable|string|max:1000',
            'imap_host' => 'required|string|max:255',
            'imap_port' => 'required|integer|min:1|max:65535',
            'imap_username' => 'required|string|max:255',
            'imap_password' => 'required|string|max:255',
            'imap_use_ssl' => 'required|boolean',
            'smtp_host' => 'required|string|max:255',
            'smtp_port' => 'required|integer|min:1|max:65535',
            'smtp_username' => 'required|string|max:255',
            'smtp_password' => 'required|string|max:255',
            'smtp_encryption' => 'required|in:tls,ssl,none',
        ]);

        $user->fill([
            'signature' => $data['signature'] ?? null,
            'imap_host' => $data['imap_host'],
            'imap_port' => (int) $data['imap_port'],
            'imap_username' => $data['imap_username'],
            'imap_password' => $data['imap_password'],
            'imap_use_ssl' => (bool) $data['imap_use_ssl'],
            'smtp_host' => $data['smtp_host'],
            'smtp_port' => (int) $data['smtp_port'],
            'smtp_username' => $data['smtp_username'],
            'smtp_password' => $data['smtp_password'],
            'smtp_encryption' => $data['smtp_encryption'] === 'none' ? '' : $data['smtp_encryption'],
        ])->save();

        return response()->json(['ok' => true]);
    }
}
