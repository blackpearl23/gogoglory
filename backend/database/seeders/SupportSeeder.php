<?php

namespace Database\Seeders;

use App\Models\AppSetting;
use App\Models\Faq;
use App\Models\LegalDocument;
use Illuminate\Database\Seeder;

/**
 * Konten bantuan & legal awal (aman untuk produksi). Tidak menimpa isi yang sudah diubah admin.
 * Data diekspor dari src/mocks/support.ts dengan `npm run export:seed`.
 */
class SupportSeeder extends Seeder
{
    public function run(): void
    {
        $data = json_decode((string) file_get_contents(__DIR__.'/data/support.json'), true);

        foreach (['support_whatsapp' => $data['settings']['whatsapp'], 'support_hours' => $data['settings']['hours']] as $key => $value) {
            AppSetting::query()->firstOrCreate(['key' => $key], ['value' => $value]);
        }

        foreach ($data['faqs'] as $faq) {
            Faq::query()->firstOrCreate(['id' => $faq['id']], [
                'category' => $faq['category'],
                'question' => $faq['question'],
                'answer_md' => $faq['answer'],
                'sort_order' => $faq['sortOrder'],
                'active' => $faq['active'],
            ]);
        }

        foreach ($data['legal'] as $doc) {
            LegalDocument::query()->firstOrCreate(['type' => $doc['type'], 'version' => $doc['version']], [
                'content_md' => $doc['content'],
                'change_summary' => $doc['changeSummary'],
                'effective_at' => $doc['effectiveAt'],
            ]);
        }
    }
}
