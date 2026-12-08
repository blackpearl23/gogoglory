<?php

namespace Tests\Feature;

use App\Enums\QuestionType;
use App\Models\Attempt;
use App\Models\Question;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PracticeTest extends TestCase
{
    use RefreshDatabase;

    public function test_subcategories_count_only_live_latihan_questions_and_split_premium_for_free_user(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->create());

        $response = $this->getJson('/api/v1/practice/subcategories?category=TWK');

        $response->assertOk()->assertJsonCount(5);
        $pancasila = collect($response->json())->firstWhere('id', 'twk-pancasila-uud');
        $this->assertSame(['questionCount' => 4, 'lockedCount' => 1], ['questionCount' => $pancasila['questionCount'], 'lockedCount' => $pancasila['lockedCount']]);
    }

    public function test_premium_user_sees_no_locked_questions(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->premium()->create());

        $response = $this->getJson('/api/v1/practice/subcategories?category=TWK');

        $pancasila = collect($response->json())->firstWhere('id', 'twk-pancasila-uud');
        $this->assertSame(5, $pancasila['questionCount']);
        $this->assertSame(0, $pancasila['lockedCount']);
    }

    public function test_subcategory_practice_uses_all_accessible_latihan_questions_of_that_subcategory(): void
    {
        $this->seedContent();
        $user = User::factory()->create();
        $this->actingFromDevice($user);

        $response = $this->postJson('/api/v1/attempts', [
            'source' => 'custom', 'mode' => 'belajar', 'subcategoryId' => 'twk-pancasila-uud', 'durationMin' => 14,
        ]);

        $response->assertOk();
        $attempt = Attempt::query()->findOrFail($response->json('attemptId'));
        $questions = Question::query()->whereIn('id', $attempt->question_ids)->get();
        $this->assertCount(4, $questions);
        $this->assertTrue($questions->every(fn (Question $q) => $q->subcategory_id === 'twk-pancasila-uud' && $q->type === QuestionType::Latihan && ! $q->is_premium));
        $this->assertSame(14 * 60, $attempt->duration_sec);
        $this->assertSame('Latihan TWK · Pancasila & UUD 1945', $attempt->title);
    }

    public function test_cat_simulation_draws_only_tryout_questions(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->create());

        $attemptId = $this->postJson('/api/v1/attempts', ['source' => 'cat', 'mode' => 'ujian'])->assertOk()->json('attemptId');

        $ids = Attempt::query()->findOrFail($attemptId)->question_ids;
        $this->assertNotEmpty($ids);
        $this->assertSame(0, Question::query()->whereIn('id', $ids)->where('type', '!=', QuestionType::Tryout)->count());
    }

    public function test_free_practice_by_category_excludes_tryout_questions(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->premium()->create());

        $attemptId = $this->postJson('/api/v1/attempts', ['source' => 'custom', 'mode' => 'belajar', 'category' => 'TIU', 'count' => 50])
            ->assertOk()->json('attemptId');

        $questions = Question::query()->whereIn('id', Attempt::query()->findOrFail($attemptId)->question_ids)->get();
        $this->assertTrue($questions->every(fn (Question $q) => $q->type === QuestionType::Latihan && $q->category->value === 'TIU'));
    }

    public function test_admin_adds_subcategory_and_uses_it_for_a_question(): void
    {
        $this->actingFromDevice(User::factory()->admin()->create());

        $subcategory = $this->postJson('/api/v1/admin/question-subcategories', ['category' => 'TIU', 'name' => 'Silogisme'])
            ->assertCreated()->assertJsonPath('category', 'TIU')->json();

        $this->assertStringStartsWith('sub-', $subcategory['id']);
        $this->postJson('/api/v1/admin/question-subcategories', ['category' => 'TIU', 'name' => 'Silogisme'])
            ->assertUnprocessable()->assertJsonPath('message', 'Subkategori dengan nama ini sudah ada.');
    }

    public function test_question_with_subcategory_from_another_category_returns_422(): void
    {
        $this->actingFromDevice(User::factory()->admin()->create());

        $response = $this->postJson('/api/v1/admin/questions', [
            'category' => 'TWK', 'subcategoryId' => 'tiu-deret-angka', 'type' => 'latihan', 'level' => 'Mudah', 'text' => 'Soal',
            'options' => [['key' => 'A', 'text' => 'a'], ['key' => 'B', 'text' => 'b']], 'answer' => 'A', 'explanation' => 'x',
        ]);

        $response->assertUnprocessable()->assertJsonPath('message', 'Pilih subkategori yang sesuai kategori.');
    }

    public function test_saved_question_copies_subcategory_name_and_type(): void
    {
        $this->actingFromDevice(User::factory()->admin()->create());

        $response = $this->postJson('/api/v1/admin/questions', [
            'category' => 'TWK', 'subcategoryId' => 'twk-sejarah', 'type' => 'tryout', 'level' => 'Mudah', 'text' => 'Soal',
            'options' => [['key' => 'A', 'text' => 'a'], ['key' => 'B', 'text' => 'b']], 'answer' => 'A', 'explanation' => 'x',
        ]);

        $response->assertCreated()->assertJsonPath('subcategory', 'Sejarah')->assertJsonPath('type', 'tryout');
    }
}
