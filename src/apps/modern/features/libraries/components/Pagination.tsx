import React, { type ChangeEvent, FC, type FocusEvent, type FormEvent, useCallback, useEffect, useState } from 'react';
import NavigateBeforeIcon from '@mui/icons-material/NavigateBefore';
import NavigateNextIcon from '@mui/icons-material/NavigateNext';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonGroup from '@mui/material/ButtonGroup';
import InputBase from '@mui/material/InputBase';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';

import globalize from 'lib/globalize';
import type { LibraryViewSettings } from 'types/library';

import { getPageCount, getPageNumber, getPageStartIndex, parsePageNumber } from '../utils/pagination';

interface PaginationProps {
    setLibraryViewSettings: React.Dispatch<React.SetStateAction<LibraryViewSettings>>
    index: number
    pageSize: number
    total: number
    disabled?: boolean
}

const Pagination: FC<PaginationProps> = ({
    setLibraryViewSettings,
    index,
    pageSize,
    total,
    disabled
}) => {
    const isSmallScreen = useMediaQuery(t => t.breakpoints.up('sm'));

    const onNextPageClick = useCallback(() => {
        setLibraryViewSettings((prevState) => ({
            ...prevState,
            StartIndex: index + pageSize
        }));
        window.scrollTo(0, 0);
    }, [index, pageSize, setLibraryViewSettings]);

    const onPreviousPageClick = useCallback(() => {
        setLibraryViewSettings((prevState) => ({
            ...prevState,
            StartIndex: Math.max(0, index - pageSize)
        }));
        window.scrollTo(0, 0);
    }, [index, pageSize, setLibraryViewSettings]);

    const currentPage = getPageNumber(index, pageSize);
    const pageCount = getPageCount(total, pageSize);
    const [pageInput, setPageInput] = useState(String(currentPage));

    useEffect(() => {
        setPageInput(String(currentPage));
    }, [currentPage]);

    const onPageInputChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
        setPageInput(e.target.value.replace(/\D/g, ''));
    }, []);

    const onPageInputFocus = useCallback((e: FocusEvent<HTMLInputElement>) => {
        e.target.select();
    }, []);

    // Enter only blurs the input so the jump runs once from the blur handler
    const onPageInputSubmit = useCallback((e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        e.currentTarget.querySelector('input')?.blur();
    }, []);

    const onPageInputBlur = useCallback(() => {
        const page = parsePageNumber(pageInput, pageCount);
        setPageInput(String(page ?? currentPage));
        if (page === undefined || page === currentPage) return;

        setLibraryViewSettings((prevState) => ({
            ...prevState,
            StartIndex: getPageStartIndex(page, pageSize)
        }));
        window.scrollTo(0, 0);
    }, [currentPage, pageCount, pageInput, pageSize, setLibraryViewSettings]);

    const label = globalize.translate('GoToPage');

    return (
        <ButtonGroup
            color='inherit'
            variant='text'
            size={isSmallScreen ? undefined : 'small'}
            sx={{ marginLeft: { xs: 'auto', sm: 0 } }}
        >
            <Button
                title={globalize.translate('Previous')}
                disabled={disabled || index == 0}
                onClick={onPreviousPageClick}
            >
                <NavigateBeforeIcon />
            </Button>

            <Box
                component='form'
                noValidate
                onSubmit={onPageInputSubmit}
                sx={{ display: 'flex', alignItems: 'center', gap: 0.75, marginX: 0.5 }}
            >
                <InputBase
                    size={isSmallScreen ? undefined : 'small'}
                    value={pageInput}
                    disabled={disabled}
                    onChange={onPageInputChange}
                    onFocus={onPageInputFocus}
                    onBlur={onPageInputBlur}
                    inputProps={{
                        'aria-label': label,
                        'data-page-jump': true,
                        enterKeyHint: 'go',
                        inputMode: 'numeric',
                        maxLength: String(pageCount).length,
                        title: label
                    }}
                    sx={{
                        border: 1,
                        borderColor: 'divider',
                        borderRadius: 1,
                        '& .MuiInputBase-input': {
                            boxSizing: 'content-box',
                            paddingX: 0.75,
                            textAlign: 'center',
                            width: `${Math.max(2, String(pageCount).length)}ch`
                        }
                    }}
                />
                <Typography
                    component='span'
                    variant='body2'
                    sx={{
                        color: disabled ? 'text.disabled' : 'text.secondary',
                        whiteSpace: 'nowrap'
                    }}
                >
                    / {pageCount}
                </Typography>
            </Box>

            <Button
                title={globalize.translate('Next')}
                disabled={disabled || index + pageSize >= total}
                onClick={onNextPageClick}
            >
                <NavigateNextIcon />
            </Button>
        </ButtonGroup>
    );
};

export default Pagination;
