"""
Script: logger.py
Purpose:
    Provide a very small and consistent logging layer for console output.
    Keeping logging in one file makes it easy to later upgrade from print-based logging
    to file logging or structured logging without changing the rest of the framework.
"""


def log(message: str) -> None:  # Define a basic logger function that prints a single message line to the console.
    print(message)  # Output the supplied message exactly as received.



def log_section(title: str) -> None:  # Define a helper function for printing a visible section header in the console.
    print("\n" + "=" * 70)  # Print a blank line followed by a long separator line to make sections easier to scan.
    print(title)  # Print the section title text itself.
    print("=" * 70)  # Print another separator line below the title.
