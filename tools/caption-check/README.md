# Caption Check

Check numbered UTF-8 SRT files offline with Node.js 24.2 or newer. No dependencies. The tool never changes the input file.

Run from the extracted folder.

    node test.mjs
    node check.mjs demo.srt 4

The second caption overlaps the first by 200 ms and ends 200 ms past the four-second video. Replace its timing line with the following and run again.

    00:00:02,000 --> 00:00:04,000

For a 45-second short run the following command.

    node check.mjs "my short.srt" 45

Omit seconds to skip the length check. Exit codes are 0 for clean, 1 for findings and 2 for usage or file errors.

Use plain timing lines with comma milliseconds. Positioning metadata is unsupported. Intentional overlaps are flagged too. Sort out-of-order cues and rerun. Check speech alignment by ear.
