<?php

namespace App\Support;

use DOMDocument;
use DOMElement;
use RuntimeException;
use ZipArchive;

final class ExcelTemplateXml
{
    /** @param callable(ZipArchive): void $edit */
    public function edit(string $path, callable $edit): void
    {
        $zip = new ZipArchive;
        if ($zip->open($path) !== true) {
            throw new RuntimeException('Не удалось открыть шаблон Excel.');
        }
        try {
            $edit($zip);
        } finally {
            if (! $zip->close()) {
                throw new RuntimeException('Не удалось сохранить архив шаблона Excel.');
            }
        }
    }

    public function readPart(ZipArchive $zip, string $path, string $errorMessage): DOMDocument
    {
        $document = new DOMDocument;
        $source = $zip->getFromName($path);
        if (! is_string($source) || ! $document->loadXML($source, LIBXML_NONET)) {
            throw new RuntimeException($errorMessage);
        }

        return $document;
    }

    public function writePart(ZipArchive $zip, string $path, DOMDocument $document, string $errorMessage): void
    {
        $source = $document->saveXML();
        if ($source === false || ! $zip->addFromString($path, $source)) {
            throw new RuntimeException($errorMessage);
        }
    }

    public function normalizeStyles(DOMDocument $styles): void
    {
        // Excel expects ARGB colors and the SpreadsheetML font element order.
        foreach ($styles->getElementsByTagName('fgColor') as $color) {
            if (strlen($color->getAttribute('rgb')) === 6) {
                $color->setAttribute('rgb', 'FF'.$color->getAttribute('rgb'));
            }
        }
        foreach ($styles->getElementsByTagName('font') as $font) {
            $children = iterator_to_array($font->childNodes);
            foreach (['b', 'i', 'strike', 'condense', 'extend', 'outline', 'shadow', 'u', 'vertAlign', 'sz', 'color', 'name', 'family', 'charset', 'scheme'] as $name) {
                foreach ($children as $child) {
                    if ($child->localName === $name) {
                        $font->appendChild($child);
                    }
                }
            }
        }
    }

    /** @param array<string, string> $attributes */
    public function listValidation(DOMDocument $sheet, string $range, string $formula, array $attributes = []): DOMElement
    {
        $validation = $sheet->createElement('dataValidation');
        foreach ([
            'type' => 'list', 'allowBlank' => '1', 'showErrorMessage' => '1',
            'showInputMessage' => '1', 'sqref' => $range, ...$attributes,
        ] as $name => $value) {
            $validation->setAttribute($name, $value);
        }
        $formulaElement = $sheet->createElement('formula1');
        $formulaElement->appendChild($sheet->createTextNode($formula));
        $validation->appendChild($formulaElement);

        return $validation;
    }

    /** @param list<DOMElement> $rules */
    public function insertDataValidations(DOMDocument $sheet, array $rules): void
    {
        $root = $sheet->documentElement;
        if ($root === null) {
            throw new RuntimeException('Не удалось прочитать лист шаблона Excel.');
        }
        $validations = $sheet->createElement('dataValidations');
        $validations->setAttribute('count', (string) count($rules));
        foreach ($rules as $rule) {
            $validations->appendChild($rule);
        }
        // SpreadsheetML requires dataValidations before these worksheet elements.
        $trailingElements = [
            'hyperlinks', 'printOptions', 'pageMargins', 'pageSetup', 'headerFooter', 'rowBreaks',
            'colBreaks', 'customProperties', 'cellWatches', 'ignoredErrors', 'smartTags', 'drawing',
            'legacyDrawing', 'legacyDrawingHF', 'picture', 'oleObjects', 'controls', 'webPublishItems',
            'tableParts', 'extLst',
        ];
        $before = null;
        foreach ($root->childNodes as $child) {
            if (in_array($child->localName, $trailingElements, true)) {
                $before = $child;
                break;
            }
        }
        $root->insertBefore($validations, $before);
    }
}
