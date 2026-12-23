import { expect, test } from 'vitest';
import { nettoyerPrenom } from './SaisiePrenom';

test.each([
  ['jules', 'Jules'], ['  Jules ', 'Jules'], ['marie lou', 'Marie-Lou'], ['ÉLOÏSE', 'Éloïse'], ['jean-baptiste', 'Jean-Baptiste'],
  ['', ''], ['Léo 2', ''], ['<b>', ''],
])('« %s » donne « %s »', (saisi, attendu) => { expect(nettoyerPrenom(saisi)).toBe(attendu); });
