/**
 * Names in tables and forms (review item A8): a column title such as "Nom" or "name"
 * types the cells below it, which alone read as words or places. Port of pii-airlock's
 * `tables.py`. Fake names only.
 */
import { describe, it, expect, beforeEach } from 'bun:test';
import { analyze } from '../../lib/detection/engine';
import { columnEntity, findColumns } from '../../lib/detection/tables';
import { applySettings, DEFAULT_SETTINGS, mustScrub } from '../../lib/policy';

beforeEach(() => applySettings(DEFAULT_SETTINGS));

const names = (text: string) => findColumns(text).names.map(([s, e]) => text.slice(s, e));
const titles = (text: string) => findColumns(text).titles.map(([s, e]) => text.slice(s, e));

describe('columnEntity', () => {
  it('reads titles in any case, accents and separators', () => {
    expect(columnEntity('Prénom')).toBe('PERSON');
    expect(columnEntity('LAST_NAME')).toBe('PERSON');
    expect(columnEntity('Work e-mail')).toBe('EMAIL_ADDRESS');
    expect(columnEntity('Date de naissance')).toBe('DATE_OF_BIRTH');
    expect(columnEntity('IP address')).toBeNull();
    expect(columnEntity('Status')).toBeNull();
  });
});

describe('findColumns', () => {
  it('a CSV with name columns', () => {
    const text = 'Nom,Prénom,Téléphone\nMartin,Paul,06 12 34 56 78\nPetit,Marc,06 11 22 33 44';
    expect(names(text)).toEqual(['Martin', 'Paul', 'Petit', 'Marc']);
    expect(titles(text)).toEqual(['Nom', 'Prénom', 'Téléphone']);
  });

  it('a TSV and a semicolon CSV', () => {
    expect(names('id\tname\temail\n1\tGarcia\tm.garcia@example.com\n2\tWhite\tkwhite@example.com'))
      .toEqual(['Garcia', 'White']);
    expect(names('Nachname;Vorname\nMüller;Anna')).toEqual(['Müller', 'Anna']);
  });

  it('a quoted CSV cell keeps its comma', () => {
    expect(names('id,Full name\n1,"Dupont, Jean"\n2,"Moreau, Paul"')).toEqual(['Dupont, Jean', 'Moreau, Paul']);
  });

  it('a Markdown table, past its rule line', () => {
    const text = 'Owners:\n\n| Name | Tests |\n|---|---|\n| Garnier | 4 |\n| Roux | 2 |';
    expect(names(text)).toEqual(['Garnier', 'Roux']);
  });

  it('surnames alone under a vague "Nom" or "Name"', () => {
    expect(names('id,Nom,Statut\n1,Moreau,actif\n2,Lefort,inactif\n3,Girard,actif'))
      .toEqual(['Moreau', 'Lefort', 'Girard']);
  });

  it('a form label alone on its line types the next line', () => {
    const text = 'Nom :\nPetit\nPrénom :\nMarc\nDate de naissance :\n12/03/1985';
    expect(names(text)).toEqual(['Petit', 'Marc']);
    expect(titles(text)).toEqual(['Nom', 'Prénom', 'Date de naissance']);
  });

  it('"Name" beside a title of things lists things, not people', () => {
    expect(names('| Name | Description |\n|---|---|\n| Mercury | Fast cache |\n| Atlas | Maps |')).toEqual([]);
    expect(names('name,type,default\nTimeout,int,30\nRetries,int,3')).toEqual([]);
  });

  it('"Name" over one cell, or over cells that are no names, is no column of people', () => {
    expect(names('id,name\n1,Garnier')).toEqual([]);
    expect(names('id,name\n1,Garnier\n2,build-cache')).toEqual([]);
  });

  it('a cell of technical words, identifiers or a lone title is no name', () => {
    expect(names('Nom,Prénom\nPython,Docker\nUserService,Total\nMoreau,Jean')).toEqual(['Moreau', 'Jean']);
  });

  it('a row with another number of cells ends the table', () => {
    expect(names('Nom,Prénom\nMoreau,Jean\nThis line, has, more cells\nPetit,Marc')).toEqual(['Moreau', 'Jean']);
  });

  it('prose with commas is no table', () => {
    expect(names('Name, address and phone are required.\nPlease, Martin, call back.')).toEqual([]);
  });
});

describe('analyze: tables and forms', () => {
  async function scrubbed(text: string): Promise<string[]> {
    const r = await analyze(text, { skipNer: true });
    return r.detections.filter(mustScrub).map((d) => d.value);
  }

  it('replaces the names under their titles, and leaves the titles', async () => {
    const found = await scrubbed('Nom,Prénom,Téléphone\nMartin,Paul,06 12 34 56 78\nPetit,Marc,06 11 22 33 44');
    expect(found).toEqual(expect.arrayContaining(['Martin', 'Paul', 'Petit', 'Marc']));
    expect(found).not.toContain('Nom');
    expect(found).not.toContain('Prénom');
  });

  it('replaces surnames alone in a CSV', async () => {
    const found = await scrubbed('id,Name,Status\n1,Fontaine,active\n2,Chevalier,left\n3,Mercier,active');
    expect(found).toEqual(['Fontaine', 'Chevalier', 'Mercier']);
  });

  it('a form', async () => {
    expect(await scrubbed('Nom :\nPetit\nPrénom :\nMarc')).toEqual(['Petit', 'Marc']);
  });
});
