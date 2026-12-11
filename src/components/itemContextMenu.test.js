import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import actionsheet from './actionSheet/actionSheet';
import toast from './toast/toast';
import { getCommands, show } from './itemContextMenu';

const { getItems, refreshItem } = vi.hoisted(() => ({
    getItems: vi.fn(),
    refreshItem: vi.fn()
}));

vi.mock('lib/jellyfin-apiclient', () => ({
    ServerConnections: {
        getApiClient: () => ({ getItems, refreshItem }),
        getApi: () => ({})
    }
}));
vi.mock('../scripts/browser', () => ({ default: { tv: false } }));
vi.mock('../scripts/clipboard', () => ({ copy: vi.fn() }));
vi.mock('../utils/dom', () => ({ default: {} }));
vi.mock('../lib/globalize', () => ({ default: { translate: key => key } }));
vi.mock('./actionSheet/actionSheet', () => ({ default: { show: vi.fn() } }));
vi.mock('./apphost', () => ({ appHost: { supports: () => false } }));
vi.mock('./router/appRouter', () => ({ appRouter: {} }));
vi.mock('./playback/playbackmanager', () => ({
    playbackManager: {
        canPlay: () => false,
        canQueue: () => false,
        getCurrentPlayer: () => null
    }
}));
vi.mock('./toast/toast', () => ({ default: vi.fn() }));
vi.mock('../scripts/settings/userSettings', () => ({}));

const movie = {
    Id: 'movie-id',
    ServerId: 'server-id',
    Type: 'Movie',
    MediaType: 'Video'
};
const administrator = { Id: 'user-id', Policy: { IsAdministrator: true } };
const etagQuery = { Ids: movie.Id, Fields: 'Etag', EnableImages: false, EnableUserData: false };
const fullReplacement = {
    Recursive: true,
    ImageRefreshMode: 'FullRefresh',
    MetadataRefreshMode: 'FullRefresh',
    ReplaceAllImages: true,
    RegenerateTrickplay: false,
    ReplaceAllMetadata: true
};
const withEtag = Etag => ({ Items: [ { Id: movie.Id, Etag } ] });

beforeEach(() => {
    vi.clearAllMocks();
    getItems.mockReset();
    refreshItem.mockReset();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('image refresh context menu', () => {
    it.each(['Movie', 'Series', 'Episode'])('offers the shortcut alongside metadata refresh for an administrator on %s', async Type => {
        const commands = await getCommands({ item: { ...movie, Type }, user: administrator });

        expect(commands).toEqual(expect.arrayContaining([
            expect.objectContaining({ id: 'refresh', name: 'RefreshMetadata' }),
            expect.objectContaining({ id: 'refreshimages', name: 'RefreshImages' })
        ]));
    });

    it('hides the shortcut from a non-administrator', async () => {
        const commands = await getCommands({ item: movie, user: { Policy: { IsAdministrator: false } } });

        expect(commands.some(command => command.id === 'refreshimages')).toBe(false);
    });

    it.each([
        { ...movie, Id: 'local-movie' },
        { ...movie, Type: 'TvChannel' },
        { ...movie, Type: 'Program' },
        { ...movie, Type: 'Recording', Status: 'InProgress' }
    ])('omits the shortcut when metadata refresh is unavailable for $Type / $Id', async item => {
        const commands = await getCommands({ item, user: administrator });

        expect(commands.some(command => command.id === 'refreshimages')).toBe(false);
    });

    it('queues the full replacement once and reports an update after the server saves the item', async () => {
        vi.useFakeTimers();
        let accept;
        getItems
            .mockResolvedValueOnce(withEtag('before'))
            .mockResolvedValueOnce(withEtag('before'))
            .mockResolvedValue(withEtag('after'));
        refreshItem.mockReturnValue(new Promise(resolve => {
            accept = resolve;
        }));
        actionsheet.show.mockResolvedValue('refreshimages');

        let settled = false;
        const result = show({ item: movie, user: administrator }).finally(() => {
            settled = true;
        });
        await vi.waitFor(() => expect(refreshItem).toHaveBeenCalledTimes(1));

        expect(getItems).toHaveBeenCalledExactlyOnceWith(administrator.Id, etagQuery);
        expect(getItems.mock.invocationCallOrder[0]).toBeLessThan(refreshItem.mock.invocationCallOrder[0]);
        expect(refreshItem).toHaveBeenCalledWith(movie.Id, fullReplacement);
        expect(toast).not.toHaveBeenCalled();

        accept();
        await vi.waitFor(() => expect(toast).toHaveBeenCalledExactlyOnceWith('RefreshQueued'));

        await vi.advanceTimersByTimeAsync(2000);
        expect(getItems).toHaveBeenCalledTimes(2);
        expect(settled).toBe(false);

        await vi.advanceTimersByTimeAsync(2000);
        await expect(result).resolves.toMatchObject({ command: 'refreshimages', updated: true });
        expect(getItems).toHaveBeenCalledTimes(3);
        expect(refreshItem).toHaveBeenCalledTimes(1);
        expect(actionsheet.show).toHaveBeenCalledTimes(1);
    });

    it('retries a failed check while waiting for the save', async () => {
        vi.useFakeTimers();
        getItems
            .mockResolvedValueOnce(withEtag('before'))
            .mockRejectedValueOnce(new Error('Temporary failure'))
            .mockResolvedValue(withEtag('after'));
        refreshItem.mockResolvedValue();
        actionsheet.show.mockResolvedValue('refreshimages');

        const result = show({ item: movie, user: administrator });
        await vi.advanceTimersByTimeAsync(4000);

        await expect(result).resolves.toMatchObject({ command: 'refreshimages', updated: true });
        expect(getItems).toHaveBeenCalledTimes(3);
    });

    it('stops waiting without an update when the save is not seen within two minutes', async () => {
        vi.useFakeTimers();
        getItems.mockResolvedValue(withEtag('before'));
        refreshItem.mockResolvedValue();
        actionsheet.show.mockResolvedValue('refreshimages');

        const result = show({ item: movie, user: administrator });
        await vi.advanceTimersByTimeAsync(120000);

        await expect(result).resolves.toMatchObject({ command: 'refreshimages', updated: false });
        expect(getItems).toHaveBeenCalledTimes(61);
        expect(toast).toHaveBeenCalledExactlyOnceWith('RefreshQueued');
    });

    it('still queues the refresh but skips waiting when the current Etag cannot be read', async () => {
        getItems.mockRejectedValue(new Error('Etag request failed'));
        refreshItem.mockResolvedValue();
        actionsheet.show.mockResolvedValue('refreshimages');

        await expect(show({ item: movie, user: administrator }))
            .resolves.toMatchObject({ command: 'refreshimages', updated: false });

        expect(refreshItem).toHaveBeenCalledExactlyOnceWith(movie.Id, fullReplacement);
        expect(toast).toHaveBeenCalledExactlyOnceWith('RefreshQueued');
        expect(getItems).toHaveBeenCalledTimes(1);
    });

    it('reports a failed request instead of claiming it was queued', async () => {
        const error = new Error('Refresh request failed');
        getItems.mockResolvedValue(withEtag('before'));
        refreshItem.mockRejectedValue(error);
        actionsheet.show.mockResolvedValue('refreshimages');

        await expect(show({ item: movie, user: administrator })).rejects.toBe(error);

        expect(toast).toHaveBeenCalledExactlyOnceWith('RefreshImagesFailed');
        expect(refreshItem).toHaveBeenCalledTimes(1);
        expect(getItems).toHaveBeenCalledTimes(1);
    });
});
