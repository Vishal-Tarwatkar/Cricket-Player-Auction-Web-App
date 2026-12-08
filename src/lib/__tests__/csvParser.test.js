import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parsePlayersCsv, SAMPLE_CSV_CONTENT } from '../csvParser.js';

describe('csvParser', () => {
  it('parses the sample CSV cleanly without errors', () => {
    const result = parsePlayersCsv(SAMPLE_CSV_CONTENT);
    assert.deepEqual(result.errors, []);
    assert.equal(result.players.length, 4);
    assert.deepEqual(result.players[0], {
      name: 'Player One',
      specialty: 'Batsman',
      basePrice: 1000,
      photoUrl: '',
    });
  });

  it('reports row-level validation errors for missing fields, invalid price, bad URL, and duplicates', () => {
    const csv = `name,specialty,base_price,photo_url
Valid Player,Bowler,1200,https://example.com/a.jpg
,Batsman,1000,
Valid Player,All-Rounder,1000,
Bad Price,Wicketkeeper,-500,ftp://invalid.com/pic.png
`;
    const result = parsePlayersCsv(csv, ['Existing Player']);
    assert.equal(result.players.length, 1);
    assert.equal(result.errors.length, 3);
    assert.equal(result.errors[0].row, 3);
    assert.match(result.errors[0].message, /Missing player name/);
    assert.equal(result.errors[1].row, 4);
    assert.match(result.errors[1].message, /Duplicate player name/);
    assert.equal(result.errors[2].row, 5);
    assert.match(result.errors[2].message, /Invalid base_price/);
    assert.match(result.errors[2].message, /Invalid photo_url/);
  });

  it('rejects CSV missing required headers', () => {
    const result = parsePlayersCsv('player,price\nAlpha,1000');
    assert.deepEqual(result.players, []);
    assert.match(result.errors[0].message, /must include at least "name" and "specialty"/);
  });
});
