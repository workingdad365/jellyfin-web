import { describe, expect, it } from 'vitest';

import { getPageCount, getPageNumber, getPageStartIndex, parsePageNumber } from './pagination';

describe('라이브러리 페이지 이동 계산', () => {
    it.each([
        [ 0, 1 ],
        [ 99, 1 ],
        [ 100, 2 ],
        [ 20000, 201 ]
    ])('시작 위치 %i는 %i페이지에 속한다', (index, page) => {
        expect(getPageNumber(index, 100)).toBe(page);
    });

    it.each([
        [ 0, 1 ],
        [ 1, 1 ],
        [ 100, 1 ],
        [ 101, 2 ],
        [ 20005, 201 ]
    ])('전체 %i개는 %i페이지다', (total, pageCount) => {
        expect(getPageCount(total, 100)).toBe(pageCount);
    });

    it('페이지 번호를 해당 페이지의 시작 위치로 변환한다', () => {
        expect(getPageStartIndex(1, 100)).toBe(0);
        expect(getPageStartIndex(101, 100)).toBe(10000);
        expect(getPageStartIndex(201, 100)).toBe(20000);
    });

    it.each([
        [ '101', 101 ],
        [ ' 7 ', 7 ],
        [ '007', 7 ],
        [ '0', 1 ],
        [ '999', 201 ]
    ])('입력값 "%s"는 %i페이지로 이동한다', (value, page) => {
        expect(parsePageNumber(value, 201)).toBe(page);
    });

    it.each([ '', ' ', '-3', '1.5', '1e2', 'abc' ])('정수가 아닌 입력값 "%s"는 무시한다', value => {
        expect(parsePageNumber(value, 201)).toBeUndefined();
    });
});
