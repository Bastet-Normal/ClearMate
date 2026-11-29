"""Verify the built Pages site using native Safari on the release Mac."""
import sys
from urllib.parse import urljoin

from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as expect
from selenium.webdriver.support.ui import WebDriverWait


def check_site(driver, base):
    wait = WebDriverWait(driver, 20)

    def click(xpath):
        wait.until(expect.element_to_be_clickable((By.XPATH, xpath))).click()

    def visible(selector):
        return wait.until(expect.visibility_of_element_located((By.CSS_SELECTOR, selector)))

    def open_list():
        driver.get(urljoin(base, "tasks/"))
        visible(".journal-intro")

    def new_refund(note):
        click("//a[normalize-space()='记一件事']")
        click("//button[@data-scenario='refund_request']")
        click("//button[contains(.,'补充订单或商家回复')]")
        click("//button[contains(.,'自己打字')]")
        field = visible("#case-description")
        assert field.get_attribute("value") == ""
        field.send_keys(note)
        wait.until(expect.visibility_of_element_located(
            (By.XPATH, "//p[contains(.,'草稿已存到本机')]")
        ))

    open_list()
    new_refund("Headphones refund")
    open_list()
    new_refund("Winter coat refund")
    open_list()
    wait.until(lambda d: len(d.find_elements(By.CSS_SELECTOR, ".draft-link")) == 2)
    links = driver.find_elements(By.CSS_SELECTOR, ".draft-link")
    assert links[0].get_attribute("href") != links[1].get_attribute("href")
    click("//a[contains(@class,'draft-link') and contains(.,'Headphones refund')]")
    visible("#case-description")
    driver.refresh()
    assert visible("#case-description").get_attribute("value") == "Headphones refund"
    click("//button[contains(.,'我还没申请')]")
    click("//button[contains(.,'保存这件事')]")
    assert visible(".saved-title").text == "Headphones refund"
    click("//button[normalize-space()='办理进展']")
    visible("#case-progress")
    open_list()
    assert visible(".draft-link strong").text == "Winter coat refund"
    assert len(driver.find_elements(By.CSS_SELECTOR, ".draft-link")) == 1
    assert visible(".case-card-title").text == "Headphones refund"
    print("Native Safari", driver.capabilities["browserVersion"], "passed independent draft and saved case flows.")


if __name__ == "__main__":
    with webdriver.Safari() as browser:
        check_site(browser, sys.argv[1].rstrip("/") + "/")
