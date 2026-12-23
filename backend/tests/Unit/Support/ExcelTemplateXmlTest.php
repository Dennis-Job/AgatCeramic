<?php

namespace Tests\Unit\Support;

use App\Support\ExcelTemplateXml;
use DOMDocument;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use RuntimeException;
use ValueError;
use ZipArchive;

class ExcelTemplateXmlTest extends TestCase
{
    #[DataProvider('worksheetTails')]
    public function test_dropdowns_follow_sheet_data_and_precede_optional_worksheet_elements(string $tail): void
    {
        $document = new DOMDocument;
        $document->loadXML('<worksheet><sheetData/>'.$tail.'</worksheet>');
        $xml = new ExcelTemplateXml;
        $xml->insertDataValidations($document, [$xml->listValidation($document, 'A2:A5001', 'A & B')]);

        $this->assertSame('dataValidations', $document->documentElement->childNodes->item(1)->localName);
        $this->assertSame('1', $document->getElementsByTagName('dataValidations')->item(0)->getAttribute('count'));
        $serialized = $document->saveXML();
        $reread = new DOMDocument;
        $this->assertTrue($reread->loadXML($serialized, LIBXML_NONET));
        $this->assertSame('A & B', $reread->getElementsByTagName('formula1')->item(0)->textContent);
    }

    public static function worksheetTails(): iterable
    {
        yield 'no trailing elements' => [''];
        foreach (['hyperlinks', 'printOptions', 'pageMargins', 'pageSetup', 'headerFooter', 'rowBreaks', 'colBreaks', 'customProperties', 'cellWatches', 'ignoredErrors', 'smartTags', 'drawing', 'legacyDrawing', 'legacyDrawingHF', 'picture', 'oleObjects', 'controls', 'webPublishItems', 'tableParts', 'extLst'] as $name) {
            yield $name => ['<'.$name.'/>'];
        }
    }

    #[DataProvider('archiveFailures')]
    public function test_archive_is_closed_after_success_and_exceptions(bool $fail): void
    {
        $path = tempnam(sys_get_temp_dir(), 'template-xml-');
        $archive = new ZipArchive;
        $archive->open($path, ZipArchive::OVERWRITE);
        $archive->addFromString('test.xml', '<test/>');
        $archive->close();
        $opened = null;
        $failure = new RuntimeException('Editing failed.');
        try {
            try {
                (new ExcelTemplateXml)->edit($path, function (ZipArchive $zip) use (&$opened, $fail, $failure): void {
                    $opened = $zip;
                    if ($fail) {
                        throw $failure;
                    }
                    $xml = new ExcelTemplateXml;
                    $document = $xml->readPart($zip, 'test.xml', 'Read failed.');
                    $document->documentElement->setAttribute('edited', 'yes');
                    $xml->writePart($zip, 'test.xml', $document, 'Write failed.');
                });
                $this->assertFalse($fail);
            } catch (RuntimeException $exception) {
                $this->assertTrue($fail);
                $this->assertSame($failure, $exception);
            }
            // Retaining the object prevents its destructor from hiding a leaked handle.
            try {
                $opened->getFromName('test.xml');
                $this->fail('The archive must already be closed.');
            } catch (ValueError) {
                $this->assertTrue($archive->open($path));
                $this->assertStringContainsString($fail ? '<test/>' : 'edited="yes"', $archive->getFromName('test.xml'));
                $archive->close();
            }
        } finally {
            $this->assertTrue(unlink($path));
        }
    }

    public static function archiveFailures(): iterable
    {
        yield 'success' => [false];
        yield 'exception' => [true];
    }

    public function test_missing_archive_is_rejected_without_creating_a_file(): void
    {
        $path = sys_get_temp_dir().'/missing-template-'.uniqid().'.xlsx';
        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('Не удалось открыть шаблон Excel.');
        (new ExcelTemplateXml)->edit($path, fn () => $this->fail('Must not edit a missing archive.'));
    }
}
