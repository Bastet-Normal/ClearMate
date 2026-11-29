"""Verify the built Pages site using native Safari on the release Mac."""
import sys
from urllib.parse import urljoin

from selenium import webdriver
from selenium.common.exceptions import StaleElementReferenceException
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as expect
from selenium.webdriver.support.ui import WebDriverWait


def check_site(driver, base):
    wait = WebDriverWait(driver, 20, ignored_exceptions=(StaleElementReferenceException,))

    def click(xpath):
        element = wait.until(expect.element_to_be_clickable((By.XPATH, xpath)))
        driver.execute_script("arguments[0].scrollIntoView({block: 'center', behavior: 'instant'})", element)
        element.click()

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
    driver.get(urljoin(base, "settings/"))
    click("//summary[normalize-space()='联系资料']")
    field = visible("input[autocomplete='name']")
    wait.until(lambda _: field.is_enabled())
    field.send_keys("Safari Test")
    click("//button[normalize-space()='保存资料']")
    wait.until(expect.visibility_of_element_located((By.XPATH, "//*[text()='本机资料已保存']")))
    wait.until(expect.invisibility_of_element_located((By.CSS_SELECTOR, ".site-notifications [role='status']")))
    click("//label/span[text()='深色']")
    wait.until(lambda d: d.find_element(By.TAG_NAME, "html").get_attribute("data-theme") == "dark")
    driver.refresh()
    wait.until(lambda d: d.find_element(By.CSS_SELECTOR, "input[value='dark']").is_selected())
    if not driver.find_element(By.CSS_SELECTOR, "input[autocomplete='name']").is_displayed():
        click("//summary[normalize-space()='联系资料']")
    wait.until(lambda _: visible("input[autocomplete='name']").get_attribute("value") == "Safari Test")
    click("//summary[normalize-space()='清理数据']")
    click("//button[normalize-space()='清空当前工作区']")
    click("//dialog//button[normalize-space()='取消']")
    open_list()
    assert visible(".draft-link strong").text == "Winter coat refund"
    assert visible(".case-card-title").text == "Headphones refund"
    print("Native Safari", driver.capabilities["browserVersion"],
          "passed independent drafts, saved cases, contact details, appearance and clear cancellation.")


if __name__ == "__main__":
    with webdriver.Safari() as browser:
        check_site(browser, sys.argv[1].rstrip("/") + "/")
